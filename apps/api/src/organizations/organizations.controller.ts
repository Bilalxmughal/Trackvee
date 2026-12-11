import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { INTERNAL_STAFF_ROLES } from '@yotrack/types';
import { Request } from 'express';
import { OrganizationsService } from './organizations.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { User } from '../users/entities/user.entity.js';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { CreateOrganizationDto, UpdateOrganizationDto } from './dto/organization-request.dto.js';
import { Organization } from './entities/organization.entity.js';

function getIp(req: Request): string { return (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || ''; }

@ApiTags('organizations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...INTERNAL_STAFF_ROLES)
@Controller('organizations')
export class OrganizationsController {
  constructor(private orgService: OrganizationsService, private audit: AuditLogsService) {}

  @Get()
  findAll(@Query('cityId') cityId?: string, @Query('type') type?: string) {
    return this.orgService.findAll(cityId, type);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.orgService.findOne(id);
  }

  @Post()
  async create(@Body() body: CreateOrganizationDto, @CurrentUser() user: User, @Req() req: Request) {
    const data = body.trackingExpiresAt === undefined ? body : {
      ...body,
      trackingExpiresAt: body.trackingExpiresAt === null ? null : new Date(body.trackingExpiresAt),
    };
    const result = await this.orgService.create(data as Partial<Organization> & { password?: string }, user.id);
    this.audit.log({ user, ip: getIp(req) }, { action: 'create', entityType: 'organization', entityId: result.id, entityName: result.name }).catch(() => {});
    return result;
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: UpdateOrganizationDto, @CurrentUser() user: User, @Req() req: Request) {
    const data = body.trackingExpiresAt === undefined ? body : {
      ...body,
      trackingExpiresAt: body.trackingExpiresAt === null ? null : new Date(body.trackingExpiresAt),
    };
    const result = await this.orgService.update(id, data as Partial<Organization> & { password?: string });
    this.audit.log({ user, ip: getIp(req) }, { action: 'update', entityType: 'organization', entityId: id, entityName: body.name ?? result.name }).catch(() => {});
    return result;
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: User, @Req() req: Request) {
    await this.orgService.remove(id);
    this.audit.log({ user, ip: getIp(req) }, { action: 'delete', entityType: 'organization', entityId: id }).catch(() => {});
  }
}
