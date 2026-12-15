import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { INTERNAL_STAFF_ROLES, type InternalStaffRole } from '@yotrack/types';
import { AllowVehicleSession } from '../auth/guards/jwt-auth.guard.js';

@Injectable()
export class AirlineAccessGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      user?: { role?: string; _isVehicle?: boolean };
    }>();
    const user = request.user;

    if (user?._isVehicle === true
      && this.reflector.get(AllowVehicleSession, context.getHandler()) === true) {
      return true;
    }

    if (INTERNAL_STAFF_ROLES.includes(user?.role as InternalStaffRole)) return true;

    throw new ForbiddenException('Airline management access requires an internal account');
  }
}
