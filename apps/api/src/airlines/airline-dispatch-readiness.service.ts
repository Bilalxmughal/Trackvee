import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { User } from '../users/entities/user.entity.js';
import { Airline } from './entities/airline.entity.js';
import {
  CreateAirlineAdHocResourceDto, CreateAirlineDispatchDriverDto, CreateAirlineDispatchRuleVersionDto,
  CreateAirlineDispatchWindowDto, DecideAirlineAdHocResourceDto, UpdateAirlineDispatchDriverDto,
  UpsertAirlineVehicleDispatchProfileDto,
} from './dto/dispatch-readiness.dto.js';

@Injectable()
export class AirlineDispatchReadinessService {
  constructor(
    @InjectRepository(Airline) private readonly airlines: Repository<Airline>,
    private readonly dataSource: DataSource,
  ) {}

  private async ownedAirline(user: User, airlineId: string): Promise<Airline> {
    const airline = await this.airlines.findOne({ where: { id: airlineId } });
    if (!airline || (!this.isInternal(user) && airline.organizationId !== user.organizationId)) {
      throw new NotFoundException('Airline not found');
    }
    if (!airline.organizationId) throw new ConflictException('Assign this airline to a client organization before configuring dispatch rules');
    return airline;
  }

  private isInternal(user: User) {
    return ['super_admin', 'admin', 'ops', 'live_ops', 'agent', 'chat_support', 'viewer'].includes(user.role);
  }

  private interval(startsAt: string, endsAt: string) {
    const start = new Date(startsAt);
    const end = new Date(endsAt);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      throw new BadRequestException('End time must be after start time');
    }
    return { start, end };
  }

  private async conflictIfOverlapping(
    manager: { query: DataSource['query'] },
    table: 'airline_dispatch_driver_windows' | 'airline_dispatch_vehicle_windows',
    scopeColumn: 'driver_id' | 'vehicle_id',
    scopeId: string,
    startsAt: Date,
    endsAt: Date,
  ) {
    const rows = await manager.query(
      `SELECT 1 FROM ${table}
       WHERE ${scopeColumn} = $1 AND starts_at < $3 AND ends_at > $2 LIMIT 1`,
      [scopeId, startsAt, endsAt],
    );
    if (rows.length) throw new ConflictException('This resource already has a window overlapping the selected time');
  }

  async listRuleVersions(user: User, airlineId: string) {
    const airline = await this.ownedAirline(user, airlineId);
    return this.dataSource.query(`
      SELECT id, airline_id AS "airlineId", base_code AS "baseCode", timezone,
             reporting_offset_minutes AS "reportingOffsetMinutes",
             pickup_offset_minutes AS "pickupOffsetMinutes",
             crew_wait_minutes AS "crewWaitMinutes",
             travel_buffer_minutes AS "travelBufferMinutes",
             fo_cp_clubbing_enabled AS "foCpClubbingEnabled",
             effective_from AS "effectiveFrom", created_at AS "createdAt"
      FROM airline_dispatch_rule_versions
      WHERE organization_id = $1 AND airline_id = $2
      ORDER BY base_code ASC, effective_from DESC, created_at DESC
    `, [airline.organizationId, airlineId]);
  }

  async createRuleVersion(user: User, airlineId: string, body: CreateAirlineDispatchRuleVersionDto) {
    const airline = await this.ownedAirline(user, airlineId);
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: body.timezone }).format(new Date());
    } catch {
      throw new BadRequestException('Choose a valid IANA timezone');
    }
    try {
      const rows = await this.dataSource.query(`
        INSERT INTO airline_dispatch_rule_versions (
          organization_id, airline_id, base_code, timezone,
          reporting_offset_minutes, pickup_offset_minutes, crew_wait_minutes,
          travel_buffer_minutes, fo_cp_clubbing_enabled, effective_from, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        RETURNING id, airline_id AS "airlineId", base_code AS "baseCode", timezone,
          reporting_offset_minutes AS "reportingOffsetMinutes",
          pickup_offset_minutes AS "pickupOffsetMinutes",
          crew_wait_minutes AS "crewWaitMinutes",
          travel_buffer_minutes AS "travelBufferMinutes",
          fo_cp_clubbing_enabled AS "foCpClubbingEnabled",
          effective_from AS "effectiveFrom", created_at AS "createdAt"
      `, [
        airline.organizationId, airlineId, body.baseCode, body.timezone,
        body.reportingOffsetMinutes, body.pickupOffsetMinutes, body.crewWaitMinutes,
        body.travelBufferMinutes, body.foCpClubbingEnabled, body.effectiveFrom, user.id,
      ]);
      return rows[0];
    } catch (error) {
      const code = (error as { code?: string; driverError?: { code?: string } })?.code
        ?? (error as { driverError?: { code?: string } })?.driverError?.code;
      if (code === '23505') throw new ConflictException('A rule version already exists for this base and effective date');
      throw error;
    }
  }

  async listVehicleProfiles(user: User, airlineId: string) {
    const airline = await this.ownedAirline(user, airlineId);
    return this.dataSource.query(`
      SELECT v.id AS "vehicleId", v.name AS "vehicleName", v.license_plate AS "licensePlate",
             v.make, v.model, v.type,
             p.id AS "profileId", p.passenger_capacity AS "passengerCapacity",
             p.luggage_capacity_pieces AS "luggageCapacityPieces",
             p.max_crew_per_ride AS "maxCrewPerRide",
             p.crew_sharing_allowed AS "crewSharingAllowed",
             p.updated_at AS "updatedAt"
      FROM airline_vehicles av
      JOIN vehicles v ON v.id = av.vehicle_id
      LEFT JOIN airline_vehicle_dispatch_profiles p
        ON p.airline_id = av.airline_id AND p.vehicle_id = av.vehicle_id
       AND p.organization_id = $1
      WHERE av.airline_id = $2 AND v.organization_id = $1
      ORDER BY v.license_plate NULLS LAST, v.name
    `, [airline.organizationId, airlineId]);
  }

  async upsertVehicleProfile(user: User, airlineId: string, vehicleId: string, body: UpsertAirlineVehicleDispatchProfileDto) {
    const airline = await this.ownedAirline(user, airlineId);
    if (body.maxCrewPerRide > body.passengerCapacity) {
      throw new BadRequestException('Maximum crew per ride cannot exceed passenger capacity');
    }
    const assigned = await this.dataSource.query(
      `SELECT 1 FROM airline_vehicles av
       JOIN vehicles v ON v.id = av.vehicle_id
       WHERE av.airline_id = $1 AND av.vehicle_id = $2 AND v.organization_id = $3 LIMIT 1`,
      [airlineId, vehicleId, airline.organizationId],
    );
    if (!assigned.length) throw new NotFoundException('This vehicle is not assigned to the selected airline');
    const rows = await this.dataSource.query(`
      INSERT INTO airline_vehicle_dispatch_profiles (
        organization_id, airline_id, vehicle_id, passenger_capacity,
        luggage_capacity_pieces, max_crew_per_ride, crew_sharing_allowed, updated_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT (airline_id, vehicle_id) DO UPDATE SET
        passenger_capacity = EXCLUDED.passenger_capacity,
        luggage_capacity_pieces = EXCLUDED.luggage_capacity_pieces,
        max_crew_per_ride = EXCLUDED.max_crew_per_ride,
        crew_sharing_allowed = EXCLUDED.crew_sharing_allowed,
        updated_by = EXCLUDED.updated_by,
        updated_at = now()
      RETURNING id, vehicle_id AS "vehicleId", passenger_capacity AS "passengerCapacity",
        luggage_capacity_pieces AS "luggageCapacityPieces", max_crew_per_ride AS "maxCrewPerRide",
        crew_sharing_allowed AS "crewSharingAllowed", updated_at AS "updatedAt"
    `, [
      airline.organizationId, airlineId, vehicleId, body.passengerCapacity,
      body.luggageCapacityPieces, body.maxCrewPerRide, body.crewSharingAllowed, user.id,
    ]);
    return rows[0];
  }

  async listDrivers(user: User, airlineId: string) {
    const airline = await this.ownedAirline(user, airlineId);
    const drivers = await this.dataSource.query(`
      SELECT id, driver_code AS "driverCode", name, phone,
             minimum_rest_minutes AS "minimumRestMinutes", active,
             created_at AS "createdAt", updated_at AS "updatedAt"
      FROM airline_dispatch_drivers
      WHERE organization_id = $1 AND airline_id = $2
      ORDER BY active DESC, name ASC
    `, [airline.organizationId, airlineId]);
    const windows = drivers.length ? await this.dataSource.query(`
      SELECT id, driver_id AS "driverId", starts_at AS "startsAt", ends_at AS "endsAt",
             window_type AS "windowType", reason, created_at AS "createdAt"
      FROM airline_dispatch_driver_windows
      WHERE organization_id = $1 AND airline_id = $2 AND driver_id = ANY($3::uuid[])
      ORDER BY starts_at DESC
    `, [airline.organizationId, airlineId, drivers.map((driver: { id: string }) => driver.id)]) : [];
    const windowsByDriver = new Map<string, unknown[]>();
    for (const window of windows) {
      const items = windowsByDriver.get(window.driverId) ?? [];
      items.push(window);
      windowsByDriver.set(window.driverId, items);
    }
    return drivers.map((driver: { id: string }) => ({ ...driver, windows: windowsByDriver.get(driver.id) ?? [] }));
  }

  async createDriver(user: User, airlineId: string, body: CreateAirlineDispatchDriverDto) {
    const airline = await this.ownedAirline(user, airlineId);
    const name = body.name.trim();
    const driverCode = body.driverCode?.trim() || null;
    if (!name) throw new BadRequestException('Driver name is required');
    try {
      const rows = await this.dataSource.query(`
        INSERT INTO airline_dispatch_drivers (
          organization_id, airline_id, driver_code, name, phone,
          minimum_rest_minutes, created_by, updated_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$7)
        RETURNING id, driver_code AS "driverCode", name, phone,
          minimum_rest_minutes AS "minimumRestMinutes", active,
          created_at AS "createdAt", updated_at AS "updatedAt"
      `, [airline.organizationId, airlineId, driverCode, name, body.phone?.trim() || null, body.minimumRestMinutes, user.id]);
      return { ...rows[0], windows: [] };
    } catch (error) {
      const code = (error as { code?: string; driverError?: { code?: string } })?.code
        ?? (error as { driverError?: { code?: string } })?.driverError?.code;
      if (code === '23505') throw new ConflictException('This driver code is already used for the selected airline');
      throw error;
    }
  }

  async updateDriver(user: User, airlineId: string, driverId: string, body: UpdateAirlineDispatchDriverDto) {
    const airline = await this.ownedAirline(user, airlineId);
    const name = body.name.trim();
    if (!name) throw new BadRequestException('Driver name is required');
    try {
      return await this.dataSource.transaction(async manager => {
        const [driver] = await manager.query(`
          SELECT id FROM airline_dispatch_drivers
          WHERE organization_id = $1 AND airline_id = $2 AND id = $3
          FOR UPDATE
        `, [airline.organizationId, airlineId, driverId]);
        if (!driver) throw new NotFoundException('Driver not found');
        if (body.minimumRestMinutes > 0) {
          const shifts = await manager.query(`
            SELECT starts_at AS "startsAt", ends_at AS "endsAt"
            FROM airline_dispatch_driver_windows
            WHERE organization_id = $1 AND airline_id = $2 AND driver_id = $3 AND window_type = 'available'
            ORDER BY starts_at
          `, [airline.organizationId, airlineId, driverId]);
          for (let index = 1; index < shifts.length; index += 1) {
            const gapMinutes = (new Date(shifts[index].startsAt).getTime() - new Date(shifts[index - 1].endsAt).getTime()) / 60_000;
            if (gapMinutes < body.minimumRestMinutes) {
              throw new ConflictException(`Existing shifts leave less than ${body.minimumRestMinutes} minutes of rest`);
            }
          }
        }
        const rows = await manager.query(`
          UPDATE airline_dispatch_drivers SET driver_code = $4, name = $5, phone = $6,
            minimum_rest_minutes = $7, active = $8, updated_by = $9, updated_at = now()
          WHERE organization_id = $1 AND airline_id = $2 AND id = $3
          RETURNING id, driver_code AS "driverCode", name, phone,
            minimum_rest_minutes AS "minimumRestMinutes", active,
            created_at AS "createdAt", updated_at AS "updatedAt"
        `, [airline.organizationId, airlineId, driverId, body.driverCode?.trim() || null, name,
          body.phone?.trim() || null, body.minimumRestMinutes, body.active, user.id]);
        return rows[0];
      });
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      const code = (error as { code?: string; driverError?: { code?: string } })?.code
        ?? (error as { driverError?: { code?: string } })?.driverError?.code;
      if (code === '23505') throw new ConflictException('This driver code is already used for the selected airline');
      throw error;
    }
  }

  async createDriverWindow(user: User, airlineId: string, driverId: string, body: CreateAirlineDispatchWindowDto) {
    const airline = await this.ownedAirline(user, airlineId);
    const { start, end } = this.interval(body.startsAt, body.endsAt);
    const reason = body.reason?.trim() || null;
    if (body.windowType === 'unavailable' && !reason) throw new BadRequestException('Enter why the driver is unavailable');
    return this.dataSource.transaction(async manager => {
      const [driver] = await manager.query(`
        SELECT minimum_rest_minutes FROM airline_dispatch_drivers
        WHERE id = $1 AND airline_id = $2 AND organization_id = $3 AND active = true
        FOR UPDATE
      `, [driverId, airlineId, airline.organizationId]);
      if (!driver) throw new NotFoundException('Active driver not found');
      await this.conflictIfOverlapping(manager, 'airline_dispatch_driver_windows', 'driver_id', driverId, start, end);
      if (body.windowType === 'available' && Number(driver.minimum_rest_minutes) > 0) {
        const adjacent = await manager.query(`
          SELECT starts_at AS "startsAt", ends_at AS "endsAt"
          FROM airline_dispatch_driver_windows
          WHERE organization_id = $1 AND airline_id = $2 AND driver_id = $3
            AND window_type = 'available' AND (ends_at <= $4 OR starts_at >= $5)
          ORDER BY starts_at
        `, [airline.organizationId, airlineId, driverId, start, end]);
        const restMs = Number(driver.minimum_rest_minutes) * 60_000;
        for (const window of adjacent as Array<{ startsAt: Date; endsAt: Date }>) {
          const gap = window.endsAt <= start
            ? start.getTime() - new Date(window.endsAt).getTime()
            : new Date(window.startsAt).getTime() - end.getTime();
          if (gap < restMs) throw new ConflictException(`Driver needs at least ${driver.minimum_rest_minutes} minutes of rest between shifts`);
        }
      }
      const rows = await manager.query(`
        INSERT INTO airline_dispatch_driver_windows (
          organization_id, airline_id, driver_id, starts_at, ends_at, window_type, reason, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        RETURNING id, driver_id AS "driverId", starts_at AS "startsAt", ends_at AS "endsAt",
          window_type AS "windowType", reason, created_at AS "createdAt"
      `, [airline.organizationId, airlineId, driverId, start, end, body.windowType, reason, user.id]);
      return rows[0];
    });
  }

  async deleteDriverWindow(user: User, airlineId: string, driverId: string, windowId: string) {
    const airline = await this.ownedAirline(user, airlineId);
    const result = await this.dataSource.query(`
      DELETE FROM airline_dispatch_driver_windows
      WHERE id = $1 AND organization_id = $2 AND airline_id = $3 AND driver_id = $4
      RETURNING id
    `, [windowId, airline.organizationId, airlineId, driverId]);
    if (!result.length) throw new NotFoundException('Driver availability window not found');
    return { deleted: true };
  }

  async listVehicleWindows(user: User, airlineId: string) {
    const profiles = await this.listVehicleProfiles(user, airlineId);
    const airline = await this.ownedAirline(user, airlineId);
    const windows = await this.dataSource.query(`
      SELECT id, vehicle_id AS "vehicleId", starts_at AS "startsAt", ends_at AS "endsAt",
             window_type AS "windowType", reason, created_at AS "createdAt"
      FROM airline_dispatch_vehicle_windows
      WHERE organization_id = $1 AND airline_id = $2
      ORDER BY starts_at DESC
    `, [airline.organizationId, airlineId]);
    const windowsByVehicle = new Map<string, unknown[]>();
    for (const window of windows) {
      const items = windowsByVehicle.get(window.vehicleId) ?? [];
      items.push(window);
      windowsByVehicle.set(window.vehicleId, items);
    }
    return profiles.map((vehicle: { vehicleId: string }) => ({ ...vehicle, windows: windowsByVehicle.get(vehicle.vehicleId) ?? [] }));
  }

  async createVehicleWindow(user: User, airlineId: string, vehicleId: string, body: CreateAirlineDispatchWindowDto) {
    const airline = await this.ownedAirline(user, airlineId);
    const { start, end } = this.interval(body.startsAt, body.endsAt);
    const reason = body.reason?.trim() || null;
    if (body.windowType === 'unavailable' && !reason) throw new BadRequestException('Enter why the vehicle is unavailable');
    return this.dataSource.transaction(async manager => {
      const [assigned] = await manager.query(`
        SELECT av.id FROM airline_vehicles av
        JOIN vehicles v ON v.id = av.vehicle_id
        WHERE av.airline_id = $1 AND av.vehicle_id = $2 AND v.organization_id = $3
        FOR UPDATE OF av
      `, [airlineId, vehicleId, airline.organizationId]);
      if (!assigned) throw new NotFoundException('This vehicle is not assigned to the selected airline');
      await this.conflictIfOverlapping(manager, 'airline_dispatch_vehicle_windows', 'vehicle_id', vehicleId, start, end);
      const rows = await manager.query(`
        INSERT INTO airline_dispatch_vehicle_windows (
          organization_id, airline_id, vehicle_id, starts_at, ends_at, window_type, reason, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        RETURNING id, vehicle_id AS "vehicleId", starts_at AS "startsAt", ends_at AS "endsAt",
          window_type AS "windowType", reason, created_at AS "createdAt"
      `, [airline.organizationId, airlineId, vehicleId, start, end, body.windowType, reason, user.id]);
      return rows[0];
    });
  }

  async deleteVehicleWindow(user: User, airlineId: string, vehicleId: string, windowId: string) {
    const airline = await this.ownedAirline(user, airlineId);
    const result = await this.dataSource.query(`
      DELETE FROM airline_dispatch_vehicle_windows
      WHERE id = $1 AND organization_id = $2 AND airline_id = $3 AND vehicle_id = $4
      RETURNING id
    `, [windowId, airline.organizationId, airlineId, vehicleId]);
    if (!result.length) throw new NotFoundException('Vehicle availability window not found');
    return { deleted: true };
  }

  async listAdHocResources(user: User, airlineId: string) {
    const airline = await this.ownedAirline(user, airlineId);
    return this.dataSource.query(`
      SELECT id, supplier_name AS "supplierName", vehicle_name AS "vehicleName",
             registration_number AS "registrationNumber", passenger_capacity AS "passengerCapacity",
             luggage_capacity_pieces AS "luggageCapacityPieces", max_crew_per_ride AS "maxCrewPerRide",
             crew_sharing_allowed AS "crewSharingAllowed", driver_name AS "driverName",
             driver_phone AS "driverPhone", starts_at AS "startsAt", ends_at AS "endsAt",
             request_reason AS "requestReason", approval_status AS "approvalStatus",
             decision_reason AS "decisionReason", created_by AS "createdBy", decided_by AS "decidedBy",
             decided_at AS "decidedAt", created_at AS "createdAt"
      FROM airline_dispatch_ad_hoc_resources
      WHERE organization_id = $1 AND airline_id = $2
      ORDER BY CASE approval_status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
        starts_at DESC, created_at DESC
    `, [airline.organizationId, airlineId]);
  }

  async createAdHocResource(user: User, airlineId: string, body: CreateAirlineAdHocResourceDto) {
    const airline = await this.ownedAirline(user, airlineId);
    const { start, end } = this.interval(body.startsAt, body.endsAt);
    if (body.maxCrewPerRide > body.passengerCapacity) throw new BadRequestException('Maximum crew per ride cannot exceed passenger capacity');
    const plate = body.registrationNumber.trim().toUpperCase();
    const required = [body.supplierName, body.vehicleName, plate, body.driverName, body.driverPhone, body.requestReason];
    if (required.some(value => !value.trim())) throw new BadRequestException('Supplier, vehicle, registration, driver contact, and request reason are required');
    return this.dataSource.transaction(async manager => {
      // Serialize temporary-resource requests per airline to prevent simultaneous duplicate bookings.
      const [lockedAirline] = await manager.query(`SELECT id FROM airlines WHERE id = $1 AND organization_id = $2 FOR UPDATE`, [airlineId, airline.organizationId]);
      if (!lockedAirline) throw new NotFoundException('Airline not found');
      const conflicts = await manager.query(`
        SELECT 1 FROM airline_dispatch_ad_hoc_resources
        WHERE organization_id = $1 AND airline_id = $2 AND upper(registration_number) = $3
          AND approval_status <> 'rejected' AND starts_at < $5 AND ends_at > $4
        UNION ALL
        SELECT 1 FROM airline_vehicles av JOIN vehicles v ON v.id = av.vehicle_id
        WHERE av.airline_id = $2 AND v.organization_id = $1
          AND upper(COALESCE(v.license_plate, '')) = $3
        LIMIT 1
      `, [airline.organizationId, airlineId, plate, start, end]);
      if (conflicts.length) throw new ConflictException('This registration already has a fleet or ad-hoc assignment in the selected time');
      const rows = await manager.query(`
        INSERT INTO airline_dispatch_ad_hoc_resources (
          organization_id, airline_id, supplier_name, vehicle_name, registration_number,
          passenger_capacity, luggage_capacity_pieces, max_crew_per_ride, crew_sharing_allowed,
          driver_name, driver_phone, starts_at, ends_at, request_reason, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
        RETURNING id, supplier_name AS "supplierName", vehicle_name AS "vehicleName",
          registration_number AS "registrationNumber", passenger_capacity AS "passengerCapacity",
          luggage_capacity_pieces AS "luggageCapacityPieces", max_crew_per_ride AS "maxCrewPerRide",
          crew_sharing_allowed AS "crewSharingAllowed", driver_name AS "driverName",
          driver_phone AS "driverPhone", starts_at AS "startsAt", ends_at AS "endsAt",
          request_reason AS "requestReason", approval_status AS "approvalStatus",
          created_by AS "createdBy", created_at AS "createdAt"
      `, [airline.organizationId, airlineId, body.supplierName.trim(), body.vehicleName.trim(), plate,
        body.passengerCapacity, body.luggageCapacityPieces, body.maxCrewPerRide, body.crewSharingAllowed,
        body.driverName.trim(), body.driverPhone.trim(), start, end, body.requestReason.trim(), user.id]);
      return rows[0];
    });
  }

  async decideAdHocResource(user: User, airlineId: string, resourceId: string, body: DecideAirlineAdHocResourceDto) {
    const airline = await this.ownedAirline(user, airlineId);
    const reason = body.reason?.trim() || null;
    if (body.decision === 'reject' && !reason) throw new BadRequestException('Enter a reason when rejecting an ad-hoc request');
    const status = body.decision === 'approve' ? 'approved' : 'rejected';
    const rows = await this.dataSource.query(`
      UPDATE airline_dispatch_ad_hoc_resources SET approval_status = $4, decision_reason = $5,
        decided_by = $6, decided_at = now()
      WHERE id = $1 AND organization_id = $2 AND airline_id = $3 AND approval_status = 'pending'
      RETURNING id, approval_status AS "approvalStatus", decision_reason AS "decisionReason",
        decided_by AS "decidedBy", decided_at AS "decidedAt"
    `, [resourceId, airline.organizationId, airlineId, status, reason, user.id]);
    if (!rows.length) {
      const exists = await this.dataSource.query(`
        SELECT 1 FROM airline_dispatch_ad_hoc_resources
        WHERE id = $1 AND organization_id = $2 AND airline_id = $3
      `, [resourceId, airline.organizationId, airlineId]);
      if (!exists.length) throw new NotFoundException('Ad-hoc resource request not found');
      throw new ConflictException('This ad-hoc request has already been reviewed');
    }
    return rows[0];
  }

  async deletePendingAdHocResource(user: User, airlineId: string, resourceId: string) {
    const airline = await this.ownedAirline(user, airlineId);
    const rows = await this.dataSource.query(`
      DELETE FROM airline_dispatch_ad_hoc_resources
      WHERE id = $1 AND organization_id = $2 AND airline_id = $3 AND approval_status = 'pending'
      RETURNING id
    `, [resourceId, airline.organizationId, airlineId]);
    if (rows.length) return { deleted: true };
    const exists = await this.dataSource.query(`
      SELECT 1 FROM airline_dispatch_ad_hoc_resources
      WHERE id = $1 AND organization_id = $2 AND airline_id = $3
    `, [resourceId, airline.organizationId, airlineId]);
    if (!exists.length) throw new NotFoundException('Ad-hoc resource request not found');
    throw new ConflictException('Only a pending ad-hoc request can be cancelled');
  }
}
