import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@yotrack/types';
import { INTERNAL_STAFF_ROLES, type InternalStaffRole } from '@yotrack/types';

export const ROLES_KEY = 'roles';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;
    const { user } = context.switchToHttp().getRequest();
    // Internal staff permissions are enforced by InternalRolePermissionInterceptor.
    // Keep these legacy role decorators as a client-role boundary only.
    if (INTERNAL_STAFF_ROLES.includes(user?.role as InternalStaffRole)) return true;
    return required.includes(user?.role);
  }
}
