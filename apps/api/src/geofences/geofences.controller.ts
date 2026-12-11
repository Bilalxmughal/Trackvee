import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { GeofencesService } from './geofences.service.js';
import { CreateGeofenceDto, UpdateGeofenceDto } from './dto/geofence-request.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { User } from '../users/entities/user.entity.js';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';

function getIp(req: Request): string { return (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || ''; }

@ApiTags('geofences')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('geofences')
export class GeofencesController {
  constructor(private svc: GeofencesService, private audit: AuditLogsService) {}

  @Get()
  findAll(@CurrentUser() user: User, @Query('orgId') orgId?: string) { return this.svc.findAll(user, orgId); }

  @Post()
  async create(@CurrentUser() user: User, @Query('orgId') orgId: string | undefined, @Body() dto: CreateGeofenceDto, @Req() req: Request) {
    const result = await this.svc.create(user, dto, orgId);
    this.audit.log({ user, ip: getIp(req) }, { action: 'create', entityType: 'geofence', entityId: result.id, entityName: result.name }).catch(() => {});
    return result;
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateGeofenceDto, @CurrentUser() user: User, @Req() req: Request) {
    const result = await this.svc.update(id, dto, user);
    this.audit.log({ user, ip: getIp(req) }, { action: 'update', entityType: 'geofence', entityId: id, entityName: dto.name ?? result.name }).catch(() => {});
    return result;
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: User, @Req() req: Request) {
    await this.svc.remove(id, user);
    this.audit.log({ user, ip: getIp(req) }, { action: 'delete', entityType: 'geofence', entityId: id }).catch(() => {});
  }
}
