import { BadRequestException } from '@nestjs/common';
import type { AirlineDutySheetRowType } from './entities/airline-duty-sheet-row.entity.js';

export const DUTY_SHEET_PARSER_VERSION = 'pdf-layout-v1';

export interface ParsedDutySheetRow {
  rowType: AirlineDutySheetRowType;
  sourcePage: number;
  sourceY: number;
  sequenceNo: string | null;
  normalizedData: Record<string, unknown>;
}

interface PdfLine { page: number; y: number; text: string; items: Array<{ x: number; text: string }>; }

function dateFromName(name: string): string | null {
  const match = name.match(/(?:^|\D)(\d{1,2})[-_.](\d{1,2})[-_.](\d{4})(?:\D|$)/);
  if (!match) return null;
  const [, day, month, year] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) return null;
  return `${year}-${month!.padStart(2, '0')}-${day!.padStart(2, '0')}`;
}

function dateFromDocument(lines: PdfLine[]): string | null {
  const monthNames: Record<string, number> = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
  for (const line of lines.filter(item => item.page === 1 && item.y > 620)) {
    const numeric = line.text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/);
    const named = line.text.match(/\b(\d{1,2})[- ]([A-Z]{3})[- ,](20\d{2})\b/i);
    const parts = numeric ? [numeric[1], numeric[2], numeric[3]] : named ? [named[1], String(monthNames[named[2]!.toUpperCase()] ?? ''), named[3]] : null;
    if (!parts || !parts[1]) continue;
    const day = Number(parts[0]); const month = Number(parts[1]); const year = Number(parts[2]);
    const candidate = new Date(Date.UTC(year, month - 1, day));
    if (candidate.getUTCFullYear() === year && candidate.getUTCMonth() === month - 1 && candidate.getUTCDate() === day) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

function clockMinutes(value: string): number | null {
  const match = value.match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]); const minutes = Number(match[2]);
  return hours <= 23 && minutes <= 59 ? hours * 60 + minutes : null;
}

function safeCrewName(value: string): string {
  const withoutContact = value.split(/\s+(?:\+?\d[\d\s().-]{6,}\d|[MF])(?:\s|$)/i)[0] ?? '';
  return withoutContact.split(/\b(?:LVP|TRN|ETOP|RHS|CRM|SEP|DGR|DG|AVSEC|FIRST AID)\b/i)[0]!
    .replace(/[\s,;]+$/, '').trim();
}

function timestampUtc(date: string, minute: number): string {
  const base = new Date(`${date}T00:00:00.000Z`);
  base.setUTCMinutes(minute);
  return base.toISOString();
}

function issuesFor(row: ParsedDutySheetRow): string[] {
  const data = row.normalizedData;
  if (row.rowType === 'flight-sector') {
    const issues: string[] = [];
    if (!data.flightNumber) issues.push('Flight number needs review');
    if (!data.origin || !data.destination) issues.push('Origin and destination need review');
    if (!data.etdUtc || !data.etaUtc) issues.push('UTC departure and arrival times need review');
    if (!data.operationalDate) issues.push('Operational date needs review');
    if (!data.base || !['LHE', 'ISB', 'KHI'].includes(String(data.base).toUpperCase())) issues.push('Operating base needs confirmation (LHE, ISB or KHI)');
    if (!row.sequenceNo) issues.push('Duty sequence needs operator confirmation');
    return issues;
  }
  if (row.rowType === 'crew-assignment' || row.rowType === 'standby' || row.rowType === 'deadhead' || row.rowType === 'deadhead-transport') {
    const issues: string[] = [];
    if (!data.crewId) issues.push('Airline Crew ID needs review');
    if (!data.name) issues.push('Crew name needs review');
    if (data.sequenceNo == null && row.rowType === 'crew-assignment') issues.push('Duty sequence needs operator confirmation');
    if (!['LHE', 'ISB', 'KHI'].includes(String(data.base ?? '').toUpperCase())) issues.push('Operating base needs confirmation (LHE, ISB or KHI)');
    return issues;
  }
  return ['This source row could not be classified; review it manually'];
}

export async function parseDutySheetPdf(buffer: Buffer, originalName: string): Promise<{ operationalDate: string | null; rows: ParsedDutySheetRow[] }> {
  if (buffer.length < 8 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new BadRequestException('The selected file is not a valid PDF');
  }

  try {
    const dynamicImport = new Function('specifier', 'return import(specifier)') as (specifier: string) => Promise<any>;
    const pdfjs = await dynamicImport('pdfjs-dist/legacy/build/pdf.mjs');
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer), isEvalSupported: false, useSystemFonts: false,
      stopAtErrors: true, maxImageSize: 0, disableFontFace: true,
    });
    const document = await loadingTask.promise;
    try {
      if (document.numPages > 30) throw new BadRequestException('Duty sheets may contain up to 30 pages');
      const lines: PdfLine[] = [];
      const sectionMarkers: Array<{ page: number; y: number; section: 'standby' | 'dhd-dht' }> = [];
      let textChars = 0;
      let textItems = 0;
      for (let pageNo = 1; pageNo <= document.numPages; pageNo++) {
        const page = await document.getPage(pageNo);
        const content = await page.getTextContent();
        const grouped = new Map<number, Array<{ x: number; text: string }>>();
        for (const item of content.items as Array<{ str?: string; transform?: number[] }>) {
          const text = item.str?.trim();
          if (!text || !item.transform) continue;
          textChars += text.length; textItems++;
          if (textChars > 1_000_000 || textItems > 100_000) throw new BadRequestException('Duty sheet PDF contains too much text to process safely');
          const x = item.transform[4]!;
          const itemY = Math.round(item.transform[5]! * 2) / 2;
          if (/\bstandby\b/i.test(text)) sectionMarkers.push({ page: pageNo, y: itemY, section: 'standby' });
          if (/\bDHD\s*\/\s*DHT\b/i.test(text)) sectionMarkers.push({ page: pageNo, y: itemY, section: 'dhd-dht' });
          // Phone, gender and contact fields start after the name column in the supplied roster layout.
          // Restrict source extraction to the operational columns and never persist page text wholesale.
          if (x > 465) continue;
          const y = itemY;
          const parts = grouped.get(y) ?? [];
          parts.push({ x, text }); grouped.set(y, parts);
        }
        for (const [y, parts] of grouped) {
          const items = parts.sort((a, b) => a.x - b.x);
          lines.push({ page: pageNo, y, text: items.map(part => part.text).join(' ').replace(/\s+/g, ' ').trim(), items });
        }
        page.cleanup();
      }
      lines.sort((a, b) => a.page - b.page || b.y - a.y);
      const operationalDate = dateFromName(originalName) ?? dateFromDocument(lines);
      const sequenceMarkers = lines.filter(line => /^\d{1,2}$/.test(line.text) && Number(line.text) > 0 && Number(line.text) <= 60);
      const nearestSequence = (line: PdfLine): string | null => {
        const nearest = sequenceMarkers.filter(marker => marker.page === line.page)
          .sort((a, b) => Math.abs(a.y - line.y) - Math.abs(b.y - line.y))[0];
        return nearest && Math.abs(nearest.y - line.y) <= 36 ? nearest.text : null;
      };
      const sectors: ParsedDutySheetRow[] = [];
      const crewRows: ParsedDutySheetRow[] = [];
      let specialMode: 'standby' | 'deadhead' | 'deadhead-transport' | null = null;
      for (let index = 0; index < lines.length; index++) {
        const line = lines[index]!;
        if (/\bstandby\b/i.test(line.text)) specialMode = 'standby';
        if (/\bDHD\b/i.test(line.text)) specialMode = 'deadhead';
        if (/\bDHT\b/i.test(line.text)) specialMode = 'deadhead-transport';

        const route = line.text.match(/\bAP-([A-Z0-9]{3})\s+([A-Z]{3})\s+([A-Z]{3})\s+(\d{2}:\d{2})\s+(\d{2}:\d{2})\s+(\d{2}:\d{2})\s+(\d{2}:\d{2})\b/);
        if (route) {
          const priorFlights = lines.slice(Math.max(0, index - 2), index).filter(candidate => candidate.page === line.page && /\b[A-Z0-9]{2}\d{3,4}\b/.test(candidate.text));
          const flightNumber = priorFlights.at(-1)?.text.match(/\b[A-Z0-9]{2}\d{3,4}\b/)?.[0] ?? null;
          sectors.push({
            rowType: 'flight-sector', sourcePage: line.page, sourceY: line.y, sequenceNo: nearestSequence(line),
            normalizedData: {
              flightNumber, aircraft: `AP-${route[1]}`, origin: route[2], destination: route[3],
              base: null, sequenceNo: nearestSequence(line),
              etdUtcTime: route[4], etaUtcTime: route[5], etdLocal: route[6], etaLocal: route[7],
              operationalDate, etdUtc: null, etaUtc: null,
            },
          });
          continue;
        }

        const crew = line.text.match(/\b(CP|FO|CS|CC)\s*-\s*\((\d{4,})\)\s*(.+)$/i);
        if (crew) {
          const cleanName = safeCrewName(crew[3]!);
          const rowType = specialMode && line.page >= 4 ? specialMode : 'crew-assignment';
          crewRows.push({
            rowType, sourcePage: line.page, sourceY: line.y, sequenceNo: nearestSequence(line),
            normalizedData: { crewId: crew[2], name: cleanName, designation: crew[1]!.toUpperCase(), sequenceNo: nearestSequence(line) },
          });
        }
      }

      // The supplied sheet puts standby crew in a different table without role prefixes.
      // Read only the ID and name columns; phone and gender columns are intentionally excluded.
      for (const line of lines.filter(item => item.page === 4)) {
        const markers = sectionMarkers.filter(marker => marker.page === line.page && marker.y > line.y).sort((a, b) => a.y - b.y);
        const activeSection = markers[0]?.section;
        if (activeSection === 'standby') {
          const id = line.items.find(item => item.x >= 275 && item.x < 325 && /^\(?\d{4,}\)?$/.test(item.text.trim()))?.text.replace(/[()]/g, '');
          if (!id) continue;
          const name = line.items.filter(item => item.x >= 325 && item.x < 465 && !/^\(?\d{4,}\)?$/.test(item.text.trim()))
            .map(item => item.text).join(' ').replace(/\s+/g, ' ').trim();
          crewRows.push({ rowType: 'standby', sourcePage: line.page, sourceY: line.y, sequenceNo: null, normalizedData: { crewId: id, name: safeCrewName(name), designation: null, sequenceNo: null } });
        } else if (activeSection === 'dhd-dht' && line.y < markers[0]!.y && line.y > markers[0]!.y - 70 && line.items.some(item => /\d{2}:\d{2}/.test(item.text))) {
          const explicitType = line.items.map(item => item.text.trim().toUpperCase()).find(value => value === 'DHD' || value === 'DHT');
          const rowType: AirlineDutySheetRowType = explicitType === 'DHD' ? 'deadhead' : explicitType === 'DHT' ? 'deadhead-transport' : 'unclassified';
          crewRows.push({
            rowType, sourcePage: line.page, sourceY: line.y, sequenceNo: null,
            normalizedData: { note: rowType === 'unclassified' ? 'Source row is in the DHD/DHT section; confirm its movement type and Crew ID.' : 'Confirm movement details against the source sheet.' },
          });
        }
      }

      // Preserve ordered sector times with explicit UTC instants. A large backwards clock jump is an overnight rollover.
      let dayOffset = 0;
      let previousMinute: number | null = null;
      for (const row of sectors) {
        const data = row.normalizedData;
        const departure = clockMinutes(String(data.etdUtcTime ?? ''));
        const arrival = clockMinutes(String(data.etaUtcTime ?? ''));
        if (departure == null || arrival == null || !operationalDate) continue;
        if (previousMinute != null && departure < previousMinute - 10 * 60) dayOffset++;
        const departureDate = new Date(`${operationalDate}T00:00:00.000Z`);
        departureDate.setUTCDate(departureDate.getUTCDate() + dayOffset);
        const departureStamp = new Date(departureDate);
        departureStamp.setUTCHours(Math.floor(departure / 60), departure % 60, 0, 0);
        let arrivalStamp = new Date(departureDate);
        arrivalStamp.setUTCHours(Math.floor(arrival / 60), arrival % 60, 0, 0);
        if (arrivalStamp <= departureStamp) arrivalStamp.setUTCDate(arrivalStamp.getUTCDate() + 1);
        Object.assign(data, { operationalDate: departureDate.toISOString().slice(0, 10), etdUtc: departureStamp.toISOString(), etaUtc: arrivalStamp.toISOString() });
        previousMinute = departure;
      }

      const rows = [...sectors, ...crewRows].sort((a, b) => a.sourcePage - b.sourcePage || b.sourceY - a.sourceY);
      const seen = new Set<string>();
      return {
        operationalDate,
        rows: rows.map((row, rowIndex) => {
          const data = row.normalizedData;
          if (row.rowType === 'flight-sector') {
            const key = `${data.flightNumber ?? ''}|${data.origin ?? ''}|${data.destination ?? ''}|${data.etdUtcTime ?? ''}`;
            if (seen.has(key)) (data as Record<string, unknown>).duplicateSourceRow = true;
            seen.add(key);
          }
          const issues = issuesFor(row);
          if (row.rowType === 'flight-sector' && data.duplicateSourceRow) issues.push('Possible duplicate flight sector; confirm before approval');
          (data as Record<string, unknown>).sourceOrder = rowIndex + 1;
          return row;
        }),
      };
    } finally {
      await loadingTask.destroy();
    }
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException('The PDF could not be read. Upload a text-based duty sheet PDF and review it before approval.');
  }
}

export function validateParsedRow(row: ParsedDutySheetRow): string[] {
  return issuesFor(row);
}
