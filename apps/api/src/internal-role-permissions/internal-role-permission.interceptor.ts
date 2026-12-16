import { CallHandler, ExecutionContext, ForbiddenException, Injectable, NestInterceptor } from '@nestjs/common';
import { INTERNAL_STAFF_ROLES, type InternalStaffRole } from '@yotrack/types';
import { Request } from 'express';
import { Observable, defer, from, mergeMap } from 'rxjs';
import { InternalRolePermissionsService } from './internal-role-permissions.service.js';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/entities/user.entity.js';

interface PermissionCheck { key: string; action: string; }

function actionFor(method: string): string {
  if (method === 'GET' || method === 'HEAD') return 'view';
  if (method === 'POST') return 'add';
  if (method === 'PUT' || method === 'PATCH') return 'edit';
  if (method === 'DELETE') return 'delete';
  return '';
}

export function resolvePermission(method: string, rawPath: string, targetRole?: string, bodyRole?: unknown): PermissionCheck[] {
  const path = rawPath.split('?')[0].replace(/^\/api\/v\d+/, '').replace(/\/$/, '') || '/';
  const verb = actionFor(method);
  const parts = path.split('/').filter(Boolean);
  const root = parts[0] ?? '';
  const rest = parts.slice(1).join('/');
  if (!verb) return [];

  if (root === 'server-operations') {
    return [{ key: 'server-operations', action: method === 'GET' ? 'view' : 'execute' }];
  }

  if (root === 'auth') {
    if (rest === 'me' || rest === 'refresh' || rest === 'login') return [{ key: 'auth', action: 'view' }];
    if (rest.startsWith('impersonate/')) return [{ key: 'users', action: 'revoke' }];
  }
  if (root === 'role-internal-permissions' || root === 'role-portal-permissions') return [{ key: 'roles', action: verb === 'view' ? 'view' : 'manage' }];
  if (root === 'org-permissions') return [{ key: 'client-users.permissions', action: method === 'GET' ? 'view' : 'edit' }];

  if (root === 'organizations') return [{ key: parts.length > 1 ? 'clients.details' : 'clients', action: verb }];
  if (root === 'users') {
    if (rest === 'org-users') return [{ key: 'client-users', action: verb }];
    if (rest === 'vehicle-access-options') return [{ key: 'client-users.permissions', action: 'view' }];
    if (/^[^/]+\/revoke$/.test(rest)) return [{ key: 'users', action: 'revoke' }];
    const assignedRole = method === 'POST' ? (typeof bodyRole === 'string' ? bodyRole : 'client_user') : targetRole;
    const isClientUser = assignedRole?.startsWith('client_') ?? false;
    return [{ key: isClientUser ? 'client-users' : 'users', action: verb }];
  }
  if (root === 'vehicles') {
    if (rest.includes('/command')) return [{ key: 'vehicles.commands', action: 'execute' }];
    if (rest.includes('/device-assignment')) return [{ key: 'vehicles.assignment', action: 'assign' }];
    if (rest.includes('/lifecycle')) return [{ key: 'vehicles.lifecycle', action: 'edit' }];
    if (rest.includes('/odometer')) return [{ key: 'vehicles.odometer', action: 'edit' }];
    if (rest.includes('/live-share')) return [{ key: 'vehicles.live-share', action: verb === 'POST' ? 'add' : verb }];
    if (rest === 'bulk-import') return [{ key: 'vehicles', action: 'import' }];
    if (rest === 'export') return [{ key: 'vehicles', action: 'export' }];
    return [{ key: 'vehicles', action: verb }];
  }
  if (root === 'devices') {
    if (rest.includes('/command')) return [{ key: 'command-center.engine-cut', action: 'execute' }];
    if (rest.includes('assignment-history') || rest === 'inventory' || rest === 'inventory/summary' || rest === 'expiring') return [{ key: 'devices.assignment', action: 'view' }];
    if (rest === 'bulk-import') return [{ key: 'devices', action: 'import' }];
    if (rest === 'export') return [{ key: 'devices', action: 'export' }];
    return [{ key: 'devices', action: verb }];
  }
  if (root === 'vehicle-groups') return [{ key: 'vehicle-groups', action: verb }];
  if (root === 'maintenance') return [{ key: 'maintenance', action: verb }];
  if (root === 'driver-behavior') {
    const settings = rest.includes('settings');
    return [{ key: settings ? 'driver-behavior.settings' : 'driver-behavior', action: verb }];
  }
  if (root === 'telemetry') return [{ key: 'telemetry', action: rest === 'export' ? 'export' : 'view' }];
  if (root === 'geofences') return [{ key: 'geofences', action: verb }];
  if (root === 'pois') return [{ key: 'pois', action: verb }];
  if (root === 'speed-zones') return [{ key: 'speed-zones', action: verb }];
  if (root === 'alerts') {
    if (rest === 'sounds' || rest.startsWith('sounds/')) return [{ key: 'notification-sounds', action: rest.endsWith('/audio') || verb === 'GET' ? 'view' : verb === 'POST' ? 'add' : verb === 'DELETE' ? 'delete' : 'edit' }];
    if (rest.startsWith('push-token')) return [{ key: 'alerts', action: 'edit' }];
    return [{ key: 'alerts', action: verb }];
  }
  if (root === 'airlines') {
    if (parts[1] === 'duty-sheet-clients') return [{ key: 'airlines.duty-sheets', action: 'view' }];
    if (parts[1] === 'flight-clients') return [{ key: 'airlines.flights', action: 'view' }];
    if (parts[1] === 'client-organizations') return [{ key: 'airlines.clients', action: 'view' }];
    if (parts[2] === 'flights') {
      if (parts[3] === 'import') return [{ key: 'airlines.flights', action: 'import' }];
      if (parts[3] === 'export') return [{ key: 'airlines.flights', action: 'export' }];
      if (parts.length === 3 || parts.length === 4 && parts[3] === '') return [{ key: 'airlines.flights', action: method === 'GET' ? 'view' : 'add' }];
      return [{ key: 'airlines.flights', action: verb === 'delete' ? 'delete' : method === 'GET' ? 'view' : 'edit' }];
    }
    if (parts[2] === 'duty-sheets') {
      const restPath = parts.slice(3);
      const action = restPath.at(-1) === 'approve' ? 'manage'
        : restPath.includes('rows') ? (verb === 'view' ? 'view' : 'edit')
          : method === 'GET' ? 'view' : 'upload';
      return [{ key: 'airlines.duty-sheets', action }];
    }
    if (parts.includes('vehicles')) {
      if (parts.at(-1) === 'logout') return [{ key: 'airlines.vehicles', action: 'revoke' }];
      if (parts.at(-1) === 'pin') return [{ key: 'airlines.vehicles', action: 'assign' }];
      return [{ key: 'airlines.vehicles', action: verb === 'DELETE' ? 'delete' : verb === 'GET' ? 'view' : 'assign' }];
    }
    if (rest.startsWith('trips/')) {
      if (rest === 'trips/bulk') return [{ key: 'airlines.trips', action: 'delete' }];
      return [{ key: 'airlines.trips', action: rest.includes('/eta') || verb === 'GET' ? 'view' : verb }];
    }
    if (parts[1] === 'settings' || parts[2] === 'settings' || rest.startsWith('settings/')) {
      return [{ key: 'airlines.settings', action: verb }];
    }
    if (parts[2] === 'crews') return [{ key: 'airlines.crew', action: verb }];
    return [{ key: 'airlines.clients', action: verb }];
  }
  if (root === 'reports') {
    if (rest.startsWith('export')) return [{ key: 'reports', action: 'export' }];
    if (rest.startsWith('saved')) return [{ key: 'reports.saved', action: verb }];
    if (rest.startsWith('schedules')) return [{ key: 'reports.schedules', action: verb }];
    return [{ key: 'reports', action: 'view' }];
  }
  if (root === 'push-notifications') {
    if (rest === 'export' || rest.endsWith('/report/export')) return [{ key: 'push-notifications', action: 'export' }];
    if (rest === 'audience/options' || rest === 'audience/preview' || rest.endsWith('/report')) return [{ key: 'push-notifications', action: 'view' }];
    if (rest.endsWith('/cancel')) return [{ key: 'push-notifications', action: 'edit' }];
    return [{ key: 'push-notifications', action: verb }];
  }
  if (root === 'mobile-app-tracking') {
    if (rest === 'install' || rest === 'events') return [];
    if (rest.startsWith('admin/')) return [{ key: 'app-tracking', action: rest.endsWith('/export') ? 'export' : 'view' }];
  }
  if (root === 'audit-logs') return [{ key: 'audit-logs', action: rest.startsWith('export') ? 'export' : 'view' }];
  if (root === 'cities') return [{ key: 'settings.cities', action: verb }];
  if (root === 'site-settings') {
    const key = rest.startsWith('app-launch') ? 'settings.app' : 'settings.website';
    return [{ key, action: verb }];
  }
  if (root === 'uploads') return [{ key: 'uploads', action: 'upload' }];
  if (root === 'share-links') return [{ key: 'vehicles.live-share', action: verb }];
  if (root === 'billing') {
    if (rest.startsWith('pricing')) {
      if (rest.startsWith('pricing/activities')) return [{ key: 'financial-pricing', action: verb === 'GET' ? 'view' : verb }];
      return [{ key: 'financial-pricing', action: verb }];
    }
    if (rest.startsWith('statement/') || rest.startsWith('invoices') || rest.startsWith('payments')) return [{ key: 'financial-statements', action: verb }];
    return [{ key: 'financial-billing', action: verb }];
  }
  return [];
}

@Injectable()
export class InternalRolePermissionInterceptor implements NestInterceptor {
  constructor(
    private readonly permissions: InternalRolePermissionsService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request & { user?: { role?: string } }>();
    const role = request.user?.role;
    if (!role || !INTERNAL_STAFF_ROLES.includes(role as InternalStaffRole)) return next.handle();
    if (role === 'super_admin') return next.handle();
    if (request.method === 'GET' && /\/api\/v\d+\/role-internal-permissions\/?$/.test(request.originalUrl ?? '')) return next.handle();
    if (request.method === 'GET' && /\/api\/v\d+\/auth\/me\/?$/.test(request.originalUrl ?? '')) return next.handle();

    return defer(async () => {
      const path = (request.originalUrl ?? request.url).split('?')[0]!.replace(/^\/api\/v\d+/, '').replace(/\/$/, '') || '/';
      const parts = path.split('/').filter(Boolean);
      let targetRole: string | undefined;
      if (parts[0] === 'users' && parts.length === 2 && ['GET', 'PATCH', 'PUT', 'DELETE'].includes(request.method)) {
        targetRole = (await this.users.findOne({ where: { id: parts[1] }, select: { id: true, role: true } }))?.role;
      }
      const checks = resolvePermission(request.method, request.originalUrl ?? request.url, targetRole, request.body?.role);
      if (checks.length === 0) throw new ForbiddenException('No permission is configured for this API action');
      const granted = await Promise.all(checks.map(check => this.permissions.can(role, check.key, check.action)));
      if (!granted.every(Boolean)) throw new ForbiddenException('Insufficient role permission');
    }).pipe(mergeMap(() => next.handle()));
  }
}
