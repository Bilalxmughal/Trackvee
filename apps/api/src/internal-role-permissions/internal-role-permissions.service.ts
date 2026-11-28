import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DEFAULT_INTERNAL_ROLE_PERMISSIONS, INTERNAL_PERMISSION_CATALOG, INTERNAL_STAFF_ROLES, LOCKED_INTERNAL_ROLES, type InternalRolePermissions, type InternalStaffRole } from '@yotrack/types';
import { Repository } from 'typeorm';
import { InternalRolePermission } from './internal-role-permission.entity.js';

@Injectable()
export class InternalRolePermissionsService {
  constructor(@InjectRepository(InternalRolePermission) private readonly repo: Repository<InternalRolePermission>) {}

  async can(role: string, key: string, action: string): Promise<boolean> {
    if (role === 'super_admin' || role === 'admin') return true;
    if (!INTERNAL_STAFF_ROLES.includes(role as InternalStaffRole)) return false;
    const permissions = await this.getRolePermissions(role as InternalStaffRole);
    return permissions[key]?.includes(action as never) ?? false;
  }

  async findAll(): Promise<Record<string, InternalRolePermissions>> {
    const rows = await this.repo.find();
    const stored = new Map(rows.map(row => [row.role, row.permissions]));
    return Object.fromEntries(INTERNAL_STAFF_ROLES.map(role => [role, this.merge(role, stored.get(role))]));
  }

  async findRole(role: string): Promise<Record<string, InternalRolePermissions>> {
    if (!INTERNAL_STAFF_ROLES.includes(role as InternalStaffRole)) throw new BadRequestException('Unknown internal role');
    return { [role]: await this.getRolePermissions(role as InternalStaffRole) };
  }

  async updateRole(role: string, input: unknown): Promise<InternalRolePermissions> {
    if (!INTERNAL_STAFF_ROLES.includes(role as InternalStaffRole)) throw new BadRequestException('Unknown internal role');
    if (LOCKED_INTERNAL_ROLES.includes(role as InternalStaffRole)) throw new ForbiddenException('This role is protected');
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Invalid permission map');
    const raw = input as Record<string, unknown>;
    const allowedKeys = new Set(INTERNAL_PERMISSION_CATALOG.map(permission => permission.key));
    for (const key of Object.keys(raw)) {
      if (!allowedKeys.has(key)) throw new BadRequestException(`Unknown permission: ${key}`);
    }
    const next: InternalRolePermissions = {};
    for (const permission of INTERNAL_PERMISSION_CATALOG) {
      const value = raw[permission.key] ?? [];
      if (!Array.isArray(value) || value.some(action => typeof action !== 'string' || !permission.actions.includes(action as never))) {
        throw new BadRequestException(`Invalid actions for ${permission.key}`);
      }
      const actions = [...new Set(value as string[])];
      if (permission.actions.includes('view') && actions.some(action => action !== 'view') && !actions.includes('view')) actions.push('view');
      next[permission.key] = actions as InternalRolePermissions[string];
    }
    await this.repo.upsert({ role, permissions: next }, { conflictPaths: ['role'] });
    this.cache.delete(role as InternalStaffRole);
    return next;
  }

  private readonly cache = new Map<InternalStaffRole, InternalRolePermissions>();

  private async getRolePermissions(role: InternalStaffRole): Promise<InternalRolePermissions> {
    const cached = this.cache.get(role);
    if (cached) return cached;
    const saved = await this.repo.findOne({ where: { role } });
    const merged = this.merge(role, saved?.permissions);
    this.cache.set(role, merged);
    return merged;
  }

  private merge(role: InternalStaffRole, saved?: Record<string, string[]>): InternalRolePermissions {
    if (LOCKED_INTERNAL_ROLES.includes(role)) return structuredClone(DEFAULT_INTERNAL_ROLE_PERMISSIONS[role]);
    const base = structuredClone(DEFAULT_INTERNAL_ROLE_PERMISSIONS[role]);
    if (!saved) return base;
    for (const permission of INTERNAL_PERMISSION_CATALOG) {
      const value = saved[permission.key];
      if (!Array.isArray(value)) continue;
      base[permission.key] = value.filter((action): action is InternalRolePermissions[string][number] => permission.actions.includes(action as never));
    }
    return base;
  }
}
