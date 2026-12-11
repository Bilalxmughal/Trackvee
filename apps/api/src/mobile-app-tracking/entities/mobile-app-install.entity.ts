import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('mobile_app_installs')
@Index('uq_mobile_app_installs_installation_id', ['installationId'], { unique: true })
@Index('ix_mobile_app_installs_org_last_seen', ['organizationId', 'lastSeenAt'])
export class MobileAppInstall {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'installation_id', type: 'uuid' }) installationId: string;
  @Column({ name: 'user_id', type: 'uuid' }) userId: string;
  @Column({ name: 'organization_id', type: 'uuid' }) organizationId: string;
  @Column({ type: 'varchar', length: 10 }) platform: 'ios' | 'android';
  @Column({ type: 'varchar', length: 100, nullable: true }) manufacturer: string | null;
  @Column({ type: 'varchar', length: 160, nullable: true }) model: string | null;
  @Column({ name: 'os_name', type: 'varchar', length: 40, nullable: true }) osName: string | null;
  @Column({ name: 'os_version', type: 'varchar', length: 80, nullable: true }) osVersion: string | null;
  @Column({ name: 'app_version', type: 'varchar', length: 40, nullable: true }) appVersion: string | null;
  @Column({ name: 'build_version', type: 'varchar', length: 40, nullable: true }) buildVersion: string | null;
  @CreateDateColumn({ name: 'first_seen_at', type: 'timestamptz' }) firstSeenAt: Date;
  @UpdateDateColumn({ name: 'last_seen_at', type: 'timestamptz' }) lastSeenAt: Date;
}
