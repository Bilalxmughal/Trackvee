import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type PushCampaignRecipientStatus = 'queued' | 'sent' | 'partial' | 'failed' | 'no_device';
export type MobileNotificationType = 'campaign' | 'alert';

@Entity('push_notification_recipients')
@Index('ix_push_recipients_campaign_status', ['campaignId', 'status'])
export class PushCampaignRecipient {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'campaign_id', type: 'uuid', nullable: true })
  campaignId: string | null;

  @Column({ name: 'notification_type', type: 'varchar', length: 12, default: 'campaign' })
  notificationType: MobileNotificationType;

  @Column({ type: 'varchar', length: 120, nullable: true })
  subject: string | null;

  @Column({ type: 'text', nullable: true })
  body: string | null;

  @Column({ name: 'alert_log_id', type: 'uuid', nullable: true })
  alertLogId: string | null;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  @Column({ name: 'user_name', type: 'varchar', length: 200, nullable: true })
  userName: string | null;

  @Column({ name: 'user_email', type: 'varchar', length: 255, nullable: true })
  userEmail: string | null;

  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId: string | null;

  @Column({ name: 'organization_name', type: 'varchar', length: 200, nullable: true })
  organizationName: string | null;

  @Column({ name: 'organization_type', type: 'varchar', length: 10, nullable: true })
  organizationType: string | null;

  @Column({ name: 'city_id', type: 'uuid', nullable: true })
  cityId: string | null;

  @Column({ name: 'city_name', type: 'varchar', length: 120, nullable: true })
  cityName: string | null;

  @Column({ type: 'varchar', length: 20, default: 'queued' })
  status: PushCampaignRecipientStatus;

  @Column({ name: 'device_count', type: 'int', default: 0 })
  deviceCount: number;

  @Column({ name: 'accepted_count', type: 'int', default: 0 })
  acceptedCount: number;

  @Column({ name: 'failed_count', type: 'int', default: 0 })
  failedCount: number;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sentAt: Date | null;

  @Column({ name: 'opened_at', type: 'timestamptz', nullable: true })
  openedAt: Date | null;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
