import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type AirlineDutySheetRowType = 'flight-sector' | 'crew-assignment' | 'standby' | 'deadhead' | 'deadhead-transport' | 'unclassified';

@Entity('airline_duty_sheet_rows')
@Index('idx_airline_duty_sheet_rows_tenant_import', ['organizationId', 'airlineId', 'importId', 'rowIndex'])
export class AirlineDutySheetRow {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'organization_id', type: 'uuid' }) organizationId: string;
  @Column({ name: 'airline_id', type: 'uuid' }) airlineId: string;
  @Column({ name: 'import_id', type: 'uuid' }) importId: string;
  @Column({ name: 'row_index', type: 'integer' }) rowIndex: number;
  @Column({ name: 'row_type', type: 'varchar', length: 32 }) rowType: AirlineDutySheetRowType;
  @Column({ name: 'source_page', type: 'integer' }) sourcePage: number;
  @Column({ name: 'source_y', type: 'numeric', precision: 8, scale: 2, nullable: true }) sourceY: number | null;
  @Column({ name: 'sequence_no', type: 'varchar', length: 30, nullable: true }) sequenceNo: string | null;
  @Column({ name: 'normalized_data', type: 'jsonb', default: () => "'{}'::jsonb" }) normalizedData: Record<string, unknown>;
  @Column({ name: 'validation_issues', type: 'jsonb', default: () => "'[]'::jsonb" }) validationIssues: string[];
  @Column({ type: 'varchar', length: 24, default: 'needs_review' }) status: 'needs_review' | 'valid' | 'invalid';
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}
