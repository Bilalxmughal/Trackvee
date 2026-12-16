import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Airline } from './entities/airline.entity.js';
import { User } from '../users/entities/user.entity.js';
import { AirlineFlightImportItemDto, CreateAirlineFlightRouteDto } from './dto/airline-flight-route.dto.js';
import { getAirlineBaseCity } from './flight-base.js';

const INTERNAL_ROLES = new Set(['super_admin', 'admin', 'ops', 'live_ops', 'agent', 'chat_support', 'viewer']);

@Injectable()
export class AirlineFlightRoutesService {
  constructor(
    @InjectRepository(Airline) private readonly airlines: Repository<Airline>,
    private readonly dataSource: DataSource,
  ) {}

  private async ownedAirline(user: User, airlineId: string): Promise<Airline> {
    const airline = await this.airlines.findOne({ where: { id: airlineId } });
    if (!airline || (!INTERNAL_ROLES.has(user.role) && airline.organizationId !== user.organizationId)) {
      throw new NotFoundException('Airline not found');
    }
    if (!airline.organizationId) throw new ConflictException('Assign this airline to a client organization before managing its flights');
    return airline;
  }

  private normalize(body: CreateAirlineFlightRouteDto) {
    const flightNumber = body.flightNumber.trim().toUpperCase();
    if (!flightNumber || !/^[A-Z0-9]{1,20}$/.test(flightNumber)) throw new BadRequestException('Flight number may contain letters and numbers only');
    return { flightNumber, baseCode: body.baseCode, isActive: body.isActive ?? true };
  }

  async list(user: User, airlineId: string) {
    const airline = await this.ownedAirline(user, airlineId);
    return (await this.dataSource.query(`
      SELECT id, airline_id AS "airlineId", flight_number AS "flightNumber",
             base_code AS "baseCode", is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"
      FROM airline_flight_routes WHERE organization_id = $1 AND airline_id = $2
      ORDER BY base_code, flight_number
    `, [airline.organizationId, airlineId])).map((route: { baseCode: string }) => ({ ...route, cityName: getAirlineBaseCity(route.baseCode) }));
  }

  async create(user: User, airlineId: string, body: CreateAirlineFlightRouteDto) {
    const airline = await this.ownedAirline(user, airlineId);
    const route = this.normalize(body);
    try {
      const [created] = await this.dataSource.query(`
        INSERT INTO airline_flight_routes (
          organization_id, airline_id, flight_number, base_code, is_active, created_by, updated_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$6)
        RETURNING id, airline_id AS "airlineId", flight_number AS "flightNumber",
                  base_code AS "baseCode", is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"
      `, [airline.organizationId, airlineId, route.flightNumber, route.baseCode, route.isActive, user.id]);
      return { ...created, cityName: getAirlineBaseCity(created.baseCode) };
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') throw new ConflictException('This flight number already exists for this airline');
      throw error;
    }
  }

  async bulkImport(user: User, airlineId: string, items: AirlineFlightImportItemDto[]) {
    const airline = await this.ownedAirline(user, airlineId);
    if (!Array.isArray(items) || items.length < 1 || items.length > 500) {
      throw new BadRequestException('Import between 1 and 500 flights at a time');
    }
    const normalized = items.map((item, index) => {
      const route = this.normalize(item);
      const expectedCity = getAirlineBaseCity(route.baseCode);
      if (item.cityName !== expectedCity) {
        throw new BadRequestException(`Row ${index + 2}: ${route.baseCode} must use city ${expectedCity}`);
      }
      return { ...route, rowNumber: item.sourceRow ?? index + 2 };
    });

    const unique = new Map<string, (typeof normalized)[number]>();
    const repeated: Array<{ rowNumber: number; flightNumber: string; reason: string }> = [];
    for (const item of normalized) {
      if (unique.has(item.flightNumber)) {
        repeated.push({ rowNumber: item.rowNumber, flightNumber: item.flightNumber, reason: 'Repeated flight number in this file' });
      } else unique.set(item.flightNumber, item);
    }
    const insertItems = [...unique.values()];
    const inserted = await this.dataSource.transaction(async manager => {
      const parameters: unknown[] = [];
      const tuples = insertItems.map((item, index) => {
        const offset = index * 7;
        parameters.push(airline.organizationId, airlineId, item.flightNumber, item.baseCode, item.isActive, user.id, user.id);
        return `($${offset + 1},$${offset + 2},$${offset + 3},$${offset + 4},$${offset + 5},$${offset + 6},$${offset + 7})`;
      });
      return manager.query(`
        INSERT INTO airline_flight_routes (
          organization_id, airline_id, flight_number, base_code, is_active, created_by, updated_by
        ) VALUES ${tuples.join(',')}
        ON CONFLICT (airline_id, flight_number) DO NOTHING
        RETURNING flight_number AS "flightNumber"
      `, parameters) as Promise<Array<{ flightNumber: string }>>;
    });
    const insertedNumbers = new Set(inserted.map(item => item.flightNumber));
    const skipped = [
      ...repeated,
      ...insertItems.filter(item => !insertedNumbers.has(item.flightNumber)).map(item => ({
        rowNumber: item.rowNumber,
        flightNumber: item.flightNumber,
        reason: 'Flight number already exists for this airline',
      })),
    ];
    return { imported: inserted.length, skipped };
  }

  async update(user: User, airlineId: string, flightId: string, body: CreateAirlineFlightRouteDto) {
    const airline = await this.ownedAirline(user, airlineId);
    const route = this.normalize(body);
    try {
      const [updated] = await this.dataSource.query(`
        UPDATE airline_flight_routes SET flight_number = $3,
          base_code = $4, is_active = $5, updated_by = $6, updated_at = now()
        WHERE id = $1 AND airline_id = $2 AND organization_id = $7
        RETURNING id, airline_id AS "airlineId", flight_number AS "flightNumber",
                  base_code AS "baseCode", is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"
      `, [flightId, airlineId, route.flightNumber, route.baseCode, route.isActive, user.id, airline.organizationId]);
      if (!updated) throw new NotFoundException('Flight route not found');
      return { ...updated, cityName: getAirlineBaseCity(updated.baseCode) };
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') throw new ConflictException('This flight number already exists for this airline');
      throw error;
    }
  }

  async remove(user: User, airlineId: string, flightId: string) {
    const airline = await this.ownedAirline(user, airlineId);
    const result = await this.dataSource.query(`
      DELETE FROM airline_flight_routes WHERE id = $1 AND airline_id = $2 AND organization_id = $3 RETURNING id
    `, [flightId, airlineId, airline.organizationId]);
    if (!result.length) throw new NotFoundException('Flight route not found');
    return { success: true };
  }
}
