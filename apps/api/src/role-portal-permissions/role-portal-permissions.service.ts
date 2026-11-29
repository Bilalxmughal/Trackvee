import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RolePortalPermission } from './role-portal-permission.entity.js';
import { CLIENT_PORTAL_PERMISSION_CATALOG, CLIENT_PORTAL_ROLE_KEYS, type PortalPermissionAction } from '@yotrack/types';

const FEATURE_ACTIONS = new Map(CLIENT_PORTAL_PERMISSION_CATALOG.map(page => [page.key, page.actions]));

@Injectable()
export class RolePortalPermissionsService {
  constructor(
    @InjectRepository(RolePortalPermission)
    private repo: Repository<RolePortalPermission>,
  ) {}

  async findAll(): Promise<Record<string, Record<string, string[]>>> {
    const rows = await this.repo.find();
    return Object.fromEntries(rows.map(r => [r.role, r.permissions]));
  }

  async updateAll(data: Record<string, Record<string, string[]>>): Promise<void> {
    for (const [role, submitted] of Object.entries(data)) {
      if (!(CLIENT_PORTAL_ROLE_KEYS as readonly string[]).includes(role)) continue;
      const permissions: Record<string, string[]> = {};
      for (const [feature, actions] of Object.entries(submitted)) {
        const supported = FEATURE_ACTIONS.get(feature);
        if (!supported || !Array.isArray(actions)) continue;
        const allowed = [...new Set(actions.filter((action): action is PortalPermissionAction => supported.includes(action as PortalPermissionAction)))];
        if (allowed.some(action => action !== 'view') && supported.includes('view') && !allowed.includes('view')) allowed.unshift('view');
        permissions[feature] = allowed;
      }
      await this.repo.upsert({ role, permissions }, { conflictPaths: ['role'] });
    }
  }
}
