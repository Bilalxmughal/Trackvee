import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('mobile_app_usage_events')
@Index('ix_mobile_app_usage_org_time', ['organizationId', 'startedAt'])
export class MobileAppUsageEvent {
  @PrimaryColumn({ name: 'event_id', type: 'uuid' }) eventId: string;
  @Column({ name: 'installation_id', type: 'uuid' }) installationId: string;
  @Column({ name: 'user_id', type: 'uuid' }) userId: string;
  @Column({ name: 'organization_id', type: 'uuid' }) organizationId: string;
  @Column({ name: 'event_type', type: 'varchar', length: 32, default: 'screen_view' }) eventType: string;
  @Column({ name: 'screen_key', type: 'varchar', length: 80, nullable: true }) screenKey: string | null;
  @Column({ name: 'placement_key', type: 'varchar', length: 80, nullable: true }) placementKey: string | null;
  @Column({ name: 'started_at', type: 'timestamptz' }) startedAt: Date;
  @Column({ name: 'ended_at', type: 'timestamptz' }) endedAt: Date;
  @Column({ name: 'duration_seconds', type: 'int', default: 0 }) durationSeconds: number;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}
