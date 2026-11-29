import { Body, Controller, ForbiddenException, Get, Param, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { INTERNAL_STAFF_ROLES, type InternalStaffRole } from '@yotrack/types';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { User } from '../users/entities/user.entity.js';
import { InternalRolePermissionsService } from './internal-role-permissions.service.js';

@ApiTags('internal-role-permissions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('role-internal-permissions')
export class InternalRolePermissionsController {
  constructor(private readonly service: InternalRolePermissionsService, private readonly audit: AuditLogsService) {}

  @Get()
  findAll(@Req() req: Request & { user: User }) {
    if (!INTERNAL_STAFF_ROLES.includes(req.user.role as InternalStaffRole)) throw new ForbiddenException();
    if (req.user.role === 'admin' || req.user.role === 'super_admin') return this.service.findAll();
    return this.service.findRole(req.user.role);
  }

  @Put(':role')
  async update(@Param('role') role: string, @Body() body: unknown, @Req() req: Request & { user: User }) {
    this.assertManager(req.user);
    if (role === 'admin' && req.user.role !== 'super_admin') throw new ForbiddenException('Only Super Admin can change Admin permissions');
    const permissions = await this.service.updateRole(role, body);
    this.audit.log({ user: req.user, ip: (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || '' }, {
      action: 'update', entityType: 'role-permissions', entityId: role, entityName: role,
    }).catch(() => {});
    return permissions;
  }

  private assertManager(user: User): void {
    if (user.role !== 'super_admin' && user.role !== 'admin') throw new ForbiddenException();
  }
}
