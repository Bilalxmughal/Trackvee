import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { User } from '../users/entities/user.entity.js';
import { Airline } from './entities/airline.entity.js';
import { CreateAirlineDispatchRuleVersionDto, UpsertAirlineVehicleDispatchProfileDto } from './dto/dispatch-readiness.dto.js';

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
}
