import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('airline_duty_sheet_imports')
@Index('uq_airline_duty_sheet_hash', ['airlineId', 'sourceSha256'], { unique: true })
export class AirlineDutySheetImport {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'organization_id', type: 'uuid' }) organizationId: string;
  @Column({ name: 'airline_id', type: 'uuid' }) airlineId: string;
  @Column({ name: 'source_sha256', type: 'char', length: 64 }) sourceSha256: string;
  @Column({ name: 'source_file_path', type: 'text', select: false }) sourceFilePath: string;
  @Column({ name: 'original_file_name', type: 'varchar', length: 255 }) originalFileName: string;
  @Column({ name: 'parser_version', type: 'varchar', length: 40 }) parserVersion: string;
  @Column({ name: 'operational_date', type: 'date', nullable: true }) operationalDate: string | null;
  @Column({ type: 'varchar', length: 24, default: 'queued' }) status: 'queued' | 'processing' | 'draft' | 'failed' | 'approved';
  @Column({ name: 'row_count', type: 'integer', default: 0 }) rowCount: number;
  @Column({ name: 'failure_reason', type: 'text', nullable: true }) failureReason: string | null;
  @Column({ name: 'uploaded_by', type: 'uuid' }) uploadedBy: string;
  @Column({ name: 'approved_by', type: 'uuid', nullable: true }) approvedBy: string | null;
  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true }) approvedAt: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}
