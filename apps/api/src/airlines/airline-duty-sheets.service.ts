import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile, unlink, chmod, realpath, readFile } from 'node:fs/promises';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Airline } from './entities/airline.entity.js';
import { AirlineCrew } from './entities/airline-crew.entity.js';
import { AirlineDutySheetImport } from './entities/airline-duty-sheet-import.entity.js';
import { AirlineDutySheetRow } from './entities/airline-duty-sheet-row.entity.js';
import { parseDutySheetPdf, DUTY_SHEET_PARSER_VERSION, type ParsedDutySheetRow, validateParsedRow } from './duty-sheet-pdf.parser.js';
import { User } from '../users/entities/user.entity.js';
import { resolveAirlineFlightBase } from './flight-base.js';

const INTERNAL_ROLES = new Set(['super_admin', 'admin', 'ops', 'live_ops', 'agent', 'chat_support', 'viewer']);
const MAX_PDF_BYTES = 20 * 1024 * 1024;
const EDITABLE_KEYS = new Set([
  'flightNumber', 'aircraft', 'origin', 'destination', 'etdUtcTime', 'etaUtcTime', 'etdLocal', 'etaLocal',
  'etdUtc', 'etaUtc', 'operationalDate', 'crewId', 'name', 'designation', 'sequenceNo', 'base', 'note',
  'rowType',
]);
type DutySheetJob = { id: string; organization_id: string; airline_id: string; original_file_name: string; source_file_path: string };

@Injectable()
export class AirlineDutySheetsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AirlineDutySheetsService.name);
  private workerTimer?: NodeJS.Timeout;
  private workerBusy = false;
  constructor(
    @InjectRepository(Airline) private readonly airlines: Repository<Airline>,
    @InjectRepository(AirlineCrew) private readonly crews: Repository<AirlineCrew>,
    @InjectRepository(AirlineDutySheetImport) private readonly imports: Repository<AirlineDutySheetImport>,
    @InjectRepository(AirlineDutySheetRow) private readonly rows: Repository<AirlineDutySheetRow>,
    private readonly dataSource: DataSource,
  ) {}

  onModuleInit() {
    this.workerTimer = setInterval(() => { void this.processQueue(); }, 3_000);
    void this.processQueue();
  }

  onModuleDestroy() {
    if (this.workerTimer) clearInterval(this.workerTimer);
  }

  private async getOwnedAirline(user: User, airlineId: string): Promise<Airline> {
    const airline = await this.airlines.findOne({ where: { id: airlineId } });
    if (!airline) throw new NotFoundException('Airline not found');
    if (!INTERNAL_ROLES.has(user.role)) {
      if (!user.organizationId || airline.organizationId !== user.organizationId) throw new NotFoundException('Airline not found');
    }
    // Dispatch records need an explicit tenant owner. Legacy tenantless airlines must be linked before import.
    if (!airline.organizationId) throw new ConflictException('Assign this airline to a client organization before importing a duty sheet');
    return airline;
  }

  async listImports(user: User, airlineId: string) {
    const airline = await this.getOwnedAirline(user, airlineId);
    return this.imports.find({
      where: { organizationId: airline.organizationId!, airlineId },
      select: { id: true, organizationId: true, airlineId: true, originalFileName: true, parserVersion: true, operationalDate: true, status: true, rowCount: true, failureReason: true, uploadedBy: true, approvedBy: true, approvedAt: true, createdAt: true, updatedAt: true },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  async upload(user: User, airlineId: string, file?: Express.Multer.File) {
    if (!file?.buffer?.length) throw new BadRequestException('Choose a duty sheet PDF to upload');
    if (file.size > MAX_PDF_BYTES) throw new BadRequestException('Duty sheet PDF must be 20 MB or smaller');
    const airline = await this.getOwnedAirline(user, airlineId);
    const hash = createHash('sha256').update(file.buffer).digest('hex');
    const existing = await this.imports.findOne({ where: { organizationId: airline.organizationId!, airlineId, sourceSha256: hash } });
    if (existing) {
      if (existing.status === 'failed') {
        existing.status = 'queued'; existing.failureReason = null; await this.imports.save(existing);
        void this.processQueue();
      }
      return this.getImport(user, airlineId, existing.id);
    }

    const safeName = basename(file.originalname || 'duty-sheet.pdf').replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 255) || 'duty-sheet.pdf';
    if (file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') throw new BadRequestException('The selected file is not a valid PDF');
    const privateRoot = resolve(process.env.AIRLINE_PRIVATE_UPLOAD_DIR || join(process.cwd(), 'private-data', 'airline-duty-sheets'));
    await mkdir(privateRoot, { recursive: true, mode: 0o700 });
    await chmod(privateRoot, 0o700);
    const actualPrivateRoot = await realpath(privateRoot);
    const publicRoot = await realpath(resolve(process.cwd(), 'public')).catch(() => resolve(process.cwd(), 'public'));
    const publicRelative = relative(publicRoot, actualPrivateRoot);
    if (publicRelative === '' || (!isAbsolute(publicRelative) && publicRelative !== '..' && !publicRelative.startsWith(`..${sep}`))) {
      throw new ConflictException('Private duty sheet storage must be outside the public directory');
    }
    const sourcePath = join(privateRoot, `${randomUUID()}.pdf`);
    await writeFile(sourcePath, file.buffer, { flag: 'wx', mode: 0o600 });
    let importId: string;
    try {
      const imported = await this.imports.save(this.imports.create({
        organizationId: airline.organizationId!, airlineId, sourceSha256: hash, sourceFilePath: sourcePath,
        originalFileName: safeName, parserVersion: DUTY_SHEET_PARSER_VERSION, operationalDate: null,
        status: 'queued', rowCount: 0, uploadedBy: user.id,
      }));
      importId = imported.id;
    } catch (error) {
      await unlink(sourcePath).catch(() => undefined);
      const errorCode = (error as { code?: string; driverError?: { code?: string } })?.code ?? (error as { driverError?: { code?: string } })?.driverError?.code;
      if (errorCode === '23505') {
        const raced = await this.imports.findOne({ where: { organizationId: airline.organizationId!, airlineId, sourceSha256: hash } });
        if (raced) return this.getImport(user, airlineId, raced.id);
      }
      throw error;
    }
    void this.processQueue();
    return this.getImport(user, airlineId, importId);
  }

  private async claimNextImport(): Promise<DutySheetJob | null> {
    return this.dataSource.transaction(async manager => {
      const selected = await manager.query(`
        SELECT * FROM airline_duty_sheet_imports
        WHERE status = 'queued'
           OR (status = 'processing' AND updated_at < now() - interval '15 minutes')
        ORDER BY created_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      `) as DutySheetJob[];
      const job = selected[0];
      if (!job) return null;
      await manager.query(`UPDATE airline_duty_sheet_imports SET status = 'processing', failure_reason = NULL, updated_at = now() WHERE id = $1 AND organization_id = $2 AND airline_id = $3`, [job.id, job.organization_id, job.airline_id]);
      return job;
    });
  }

  private async processQueue() {
    if (this.workerBusy) return;
    this.workerBusy = true;
    try {
      // Bound one polling run so parsing cannot starve other API work.
      for (let index = 0; index < 2; index++) {
        const job = await this.claimNextImport();
        if (!job) break;
        try {
          const sourcePath = job.source_file_path;
          if (!sourcePath) throw new Error('SOURCE_FILE_MISSING');
          const buffer = await readFile(sourcePath);
          const parsed = await parseDutySheetPdf(buffer, job.original_file_name);
          const crewList = await this.crews.find({ where: { airlineId: job.airline_id }, select: { id: true, airlineCrewId: true, name: true } });
          const exactCrew = new Map(crewList.filter(crew => crew.airlineCrewId).map(crew => [crew.airlineCrewId!.trim(), crew]));
          const flightRoutes = await this.dataSource.query(`
            SELECT flight_number, origin_code, destination_code, base_code
            FROM airline_flight_routes
            WHERE organization_id = $1 AND airline_id = $2 AND is_active = true
          `, [job.organization_id, job.airline_id]) as Array<{ flight_number: string; origin_code: string; destination_code: string; base_code: string }>;
          const routeKey = (flightNumber: unknown, origin: unknown, destination: unknown) =>
            [flightNumber, origin, destination].map(value => String(value ?? '').trim().toUpperCase()).join('|');
          const baseBySequence = new Map<string, Set<string>>();
          for (const source of parsed.rows.filter(row => row.rowType === 'flight-sector')) {
            const data = source.normalizedData;
            const catalog = flightRoutes.find(route => routeKey(route.flight_number, route.origin_code, route.destination_code)
              === routeKey(data.flightNumber, data.origin, data.destination));
            const resolved = resolveAirlineFlightBase(data.origin, data.destination, catalog?.base_code);
            data.base = resolved.base;
            data.baseSource = resolved.source;
            if (source.sequenceNo && resolved.base) {
              const bases = baseBySequence.get(source.sequenceNo) ?? new Set<string>();
              bases.add(resolved.base);
              baseBySequence.set(source.sequenceNo, bases);
            }
          }
          for (const source of parsed.rows.filter(row => ['crew-assignment', 'standby', 'deadhead', 'deadhead-transport'].includes(row.rowType))) {
            const data = source.normalizedData;
            const bases = source.sequenceNo ? baseBySequence.get(source.sequenceNo) : undefined;
            if (bases?.size === 1) {
              data.base = [...bases][0];
              data.baseSource = 'duty-sequence';
            } else {
              data.base = null;
              data.baseSource = 'needs-review';
              if (bases && bases.size > 1) data.baseIssue = 'This duty sequence covers more than one base';
            }
          }
          await this.dataSource.transaction(async manager => {
            const rowRepo = manager.getRepository(AirlineDutySheetRow);
            const rowEntities = parsed.rows.map((source, rowIndex) => {
              const normalizedData = { ...source.normalizedData };
              const issues = validateParsedRow(source);
              if (typeof normalizedData.baseIssue === 'string') issues.push(normalizedData.baseIssue);
              if (['crew-assignment', 'standby', 'deadhead', 'deadhead-transport'].includes(source.rowType)
                && !['LHE', 'ISB', 'KHI'].includes(String(normalizedData.base ?? '').toUpperCase())) {
                issues.push('Operating base needs confirmation; assign this row to LHE, ISB or KHI');
              }
              if (normalizedData.duplicateSourceRow) issues.push('Possible duplicate flight sector; confirm before approval');
              if (['crew-assignment', 'standby', 'deadhead', 'deadhead-transport'].includes(source.rowType)) {
                const crewId = typeof normalizedData.crewId === 'string' ? normalizedData.crewId.trim() : '';
                const match = exactCrew.get(crewId);
                normalizedData.matchStatus = match ? 'matched' : 'unmatched';
                if (match) {
                  normalizedData.crewRecordId = match.id;
                  if (typeof normalizedData.name === 'string' && match.name.trim().toLocaleLowerCase() !== normalizedData.name.trim().toLocaleLowerCase()) {
                    issues.push('Crew name differs from the exact Crew ID record; confirm the roster update');
                  }
                } else if (crewId) issues.push('No exact Crew ID match exists for this airline');
              }
              const validationIssues = [...new Set(issues)];
              return rowRepo.create({
                organizationId: job.organization_id, airlineId: job.airline_id,
                importId: String(job.id), rowIndex: rowIndex + 1, rowType: source.rowType,
                sourcePage: source.sourcePage, sourceY: source.sourceY, sequenceNo: source.sequenceNo,
                normalizedData, validationIssues, status: validationIssues.length ? 'invalid' : 'valid',
              });
            });
            if (rowEntities.length) await rowRepo.save(rowEntities);
            await manager.query(`UPDATE airline_duty_sheet_imports SET status = 'draft', operational_date = $1, row_count = $2, failure_reason = NULL, updated_at = now() WHERE id = $3 AND organization_id = $4 AND airline_id = $5`, [parsed.operationalDate, parsed.rows.length, job.id, job.organization_id, job.airline_id]);
          });
        } catch (error) {
          this.logger.warn(`Duty sheet import ${job.id} could not be parsed (${(error as { status?: number; code?: string })?.code ?? (error as Error).name})`);
          await this.imports.update(
            { id: job.id, organizationId: job.organization_id, airlineId: job.airline_id },
            { status: 'failed', failureReason: error instanceof BadRequestException ? error.message : 'The duty sheet could not be parsed. Confirm it is a supported text-based PDF and upload again.' },
          );
        }
      }
    } catch (error) {
      this.logger.error(`Duty sheet worker polling failed (${(error as Error).name})`);
    } finally { this.workerBusy = false; }
  }

  async getImport(user: User, airlineId: string, importId: string) {
    const airline = await this.getOwnedAirline(user, airlineId);
    const imported = await this.imports.findOne({ where: { id: importId, organizationId: airline.organizationId!, airlineId } });
    if (!imported) throw new NotFoundException('Duty sheet import not found');
    const rows = await this.rows.find({
      where: { importId, organizationId: airline.organizationId!, airlineId },
      order: { rowIndex: 'ASC' },
    });
    return { ...imported, rows };
  }

  async updateRow(user: User, airlineId: string, importId: string, rowId: string, patch: Record<string, unknown>) {
    const current = await this.getImport(user, airlineId, importId);
    if (current.status !== 'draft') throw new ConflictException('Approved duty sheet imports cannot be edited');
    if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.keys(patch).some(key => !EDITABLE_KEYS.has(key))) {
      throw new BadRequestException('Only reviewed flight, crew and operational time fields can be edited');
    }
    const row = current.rows.find(item => item.id === rowId);
    if (!row) throw new NotFoundException('Duty sheet row not found');
    if (patch.rowType !== undefined) {
      const allowedTypes = new Set(['flight-sector', 'crew-assignment', 'standby', 'deadhead', 'deadhead-transport']);
      if (row.rowType !== 'unclassified' || typeof patch.rowType !== 'string' || !allowedTypes.has(patch.rowType)) {
        throw new BadRequestException('Choose a valid movement type for this unclassified source row');
      }
      row.rowType = patch.rowType as AirlineDutySheetRow['rowType'];
    }
    const next = { ...row.normalizedData };
    for (const [key, value] of Object.entries(patch)) {
      if (key === 'rowType') continue;
      if (typeof value !== 'string' || value.length > 160) throw new BadRequestException(`Invalid ${key}`);
      if (key === 'name' && /(?:\+?\d[\d\s().-]{6,}\d|\s+[MF]$)/i.test(value)) {
        throw new BadRequestException('Contact details and gender must not be entered in crew names');
      }
      next[key] = value.trim() || null;
    }
    if (patch.base !== undefined) {
      next.baseSource = 'operator';
      if (['LHE', 'ISB', 'KHI'].includes(String(patch.base).toUpperCase())) delete next.baseIssue;
    }
    if (typeof patch.sequenceNo === 'string') row.sequenceNo = patch.sequenceNo.trim() || null;
    // Reject anything that could smuggle private contact/location fields into the solver-facing draft.
    for (const key of Object.keys(next)) {
      if (/phone|gender|latitude|longitude|coordinate|address|home/i.test(key)) delete next[key];
    }
    if (row.rowType === 'flight-sector') {
      const origin = String(next.origin ?? '').trim().toUpperCase();
      const destination = String(next.destination ?? '').trim().toUpperCase();
      if ((origin === 'LHE' || destination === 'LHE') && String(next.base ?? '').toUpperCase() !== 'LHE') {
        throw new BadRequestException('A flight sector containing LHE must use the LHE base');
      }
      const date = typeof next.operationalDate === 'string' ? next.operationalDate : '';
      const dateValue = new Date(`${date}T00:00:00.000Z`);
      const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(dateValue.getTime()) && dateValue.toISOString().slice(0, 10) === date;
      const toStamp = (time: unknown) => {
        if (typeof time !== 'string' || !/^\d{2}:\d{2}$/.test(time)) return null;
        const [hours, minutes] = time.split(':').map(Number);
        return hours! <= 23 && minutes! <= 59 && dateValid ? `${date}T${time}:00.000Z` : null;
      };
      const etd = toStamp(next.etdUtcTime);
      let eta = toStamp(next.etaUtcTime);
      if (etd && eta && new Date(eta).getTime() <= new Date(etd).getTime()) eta = new Date(new Date(eta).getTime() + 86_400_000).toISOString();
      next.etdUtc = etd; next.etaUtc = eta;
    }
    const parseRow: ParsedDutySheetRow = { rowType: row.rowType, sourcePage: row.sourcePage, sourceY: Number(row.sourceY), sequenceNo: row.sequenceNo, normalizedData: next };
    const issues = validateParsedRow(parseRow);
    if (['crew-assignment', 'standby', 'deadhead', 'deadhead-transport'].includes(row.rowType)) {
      const crewId = typeof next.crewId === 'string' ? next.crewId.trim() : '';
      const exact = crewId ? await this.crews.findOne({ where: { airlineId, airlineCrewId: crewId }, select: { id: true, name: true } }) : null;
      next.matchStatus = exact ? 'matched' : 'unmatched';
      next.crewRecordId = exact?.id ?? null;
      if (crewId && !exact) issues.push('No exact Crew ID match exists for this airline');
      if (exact && typeof next.name === 'string' && exact.name.trim().toLocaleLowerCase() !== next.name.trim().toLocaleLowerCase()) issues.push('Crew name differs from the exact Crew ID record; confirm the roster update');
    }
    row.normalizedData = next;
    row.validationIssues = [...new Set(issues)];
    row.status = row.validationIssues.length ? 'invalid' : 'valid';
    await this.rows.save(row);
    return this.getImport(user, airlineId, importId);
  }

  async approve(user: User, airlineId: string, importId: string) {
    const current = await this.getImport(user, airlineId, importId);
    if (current.status === 'approved') return current;
    if (!current.rows.length) throw new ConflictException('This duty sheet has no reviewable rows');
    const invalid = current.rows.filter(row => row.status !== 'valid' || row.validationIssues.length > 0);
    if (invalid.length) throw new ConflictException(`Resolve all ${invalid.length} invalid or ambiguous rows before approval`);
    current.status = 'approved'; current.approvedBy = user.id; current.approvedAt = new Date();
    await this.imports.save(current);
    return this.getImport(user, airlineId, importId);
  }
}
