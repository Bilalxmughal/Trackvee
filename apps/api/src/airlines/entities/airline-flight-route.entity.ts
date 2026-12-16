import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('airline_flight_routes')
export class AirlineFlightRoute {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'organization_id', type: 'uuid' }) organizationId: string;
  @Column({ name: 'airline_id', type: 'uuid' }) airlineId: string;
  @Column({ name: 'flight_number', type: 'varchar', length: 20 }) flightNumber: string;
  @Column({ name: 'origin_code', type: 'varchar', length: 3 }) originCode: string;
  @Column({ name: 'destination_code', type: 'varchar', length: 3 }) destinationCode: string;
  @Column({ name: 'base_code', type: 'varchar', length: 3 }) baseCode: string;
  @Column({ name: 'is_active', type: 'boolean', default: true }) isActive: boolean;
  @Column({ name: 'created_by', type: 'uuid' }) createdBy: string;
  @Column({ name: 'updated_by', type: 'uuid' }) updatedBy: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}
