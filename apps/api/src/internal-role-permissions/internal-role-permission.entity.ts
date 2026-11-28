import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('internal_role_permissions')
export class InternalRolePermission {
  @PrimaryColumn({ type: 'varchar', length: 30 })
  role: string;

  @Column({ type: 'jsonb', default: {} })
  permissions: Record<string, string[]>;
}
