import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, Headers, UnauthorizedException, HttpCode, Req, Res, ForbiddenException } from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { DevicesService } from './devices.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { User } from '../users/entities/user.entity.js';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { OrgPermissionsService } from '../org-permissions/org-permissions.service.js';
import { RolePortalPermissionsService } from '../role-portal-permissions/role-portal-permissions.service.js';
import { effectiveClientActions, INTERNAL_ROLES } from '../org-permissions/client-feature-access.js';
import { CreateDeviceDto, DeviceBulkImportDto, DeviceCheckinDto, DeviceCommandDto, UpdateDeviceDto } from './dto/device-request.dto.js';

function getIp(req: Request): string { return (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || ''; }

@ApiTags('devices')
@Controller('devices')
export class DevicesController {
  constructor(
    private devicesService: DevicesService,
    private audit: AuditLogsService,
    private orgPermissions: OrgPermissionsService,
    private rolePermissions: RolePortalPermissionsService,
  ) {}

  @Post('checkin')
  async checkin(
    @Headers('x-internal-key') key: string,
    @Body() body: DeviceCheckinDto,
  ) {
    const expected = process.env.INTERNAL_API_KEY;
    if (!expected || key !== expected) throw new UnauthorizedException('Invalid internal key');
    if (!await this.devicesService.findByImei(body.imei)) throw new UnauthorizedException('Unknown device');
    if (body.ignition !== undefined) {
      await this.devicesService.saveHeartbeat(body.imei, {
        ignition: body.ignition,
        externalPower: body.externalPower ?? false,
        immobilizer: body.immobilizer ?? false,
        voltageLevel: body.voltageLevel ?? 0,
        gsmSignal: body.gsmSignal ?? 0,
      }).catch(() => {});
    } else {
      await this.devicesService.updateLastSeen(body.imei).catch(() => {});
    }
    return { ok: true };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('expiring')
  getExpiring(@CurrentUser() user: User, @Query('days') days?: string) {
    return this.devicesService.getExpiring(user, days ? +days : 30);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('bulk-import')
  bulkImport(@CurrentUser() user: User, @Body() body: DeviceBulkImportDto) {
    return this.devicesService.bulkImport(user, body.items);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('export')
  async exportCsv(@CurrentUser() user: User, @Query('cityId') cityId: string | undefined, @Res() res: Response) {
    const csv = await this.devicesService.exportCsv(user, cityId);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="devices.csv"');
    res.send(csv);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(@CurrentUser() user: User, @Query('cityId') cityId?: string) {
    if (!INTERNAL_ROLES.has(user.role)) {
      const features = ['vehicles', 'map', 'alerts', 'share-links'];
      const access = await Promise.all(features.map(feature => effectiveClientActions(user, feature, this.orgPermissions, this.rolePermissions)));
      if (!access.some(actions => actions.includes('view') || actions.includes('add'))) throw new ForbiddenException('Vehicle access required');
    }
    return this.devicesService.findAll(user, cityId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('inventory')
  inventory(
    @CurrentUser() user: User,
    @Query('cityId') cityId?: string,
    @Query('organizationId') organizationId?: string,
    @Query('ownerId') ownerId?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('search') search?: string,
  ) {
    return this.devicesService.inventory(user, { cityId, organizationId, ownerId, status, from, to, search });
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('inventory/summary')
  inventorySummary(@CurrentUser() user: User, @Query('cityId') cityId?: string) {
    return this.devicesService.inventorySummary(user, cityId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('vehicle/:vehicleId/assignment-history')
  assignmentHistory(@Param('vehicleId') vehicleId: string, @CurrentUser() user: User) {
    return this.devicesService.assignmentHistory(vehicleId, user);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get(':id/assignment-history')
  deviceAssignmentHistory(@Param('id') id: string, @CurrentUser() user: User) {
    return this.devicesService.deviceAssignmentHistory(id, user);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.devicesService.findOneForUser(id, user);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post()
  async create(@Body() body: CreateDeviceDto, @CurrentUser() user: User, @Req() req: Request) {
    const result = await this.devicesService.create(user, body);
    this.audit.log({ user, ip: getIp(req) }, { action: 'create', entityType: 'device', entityId: result.id, entityName: (result as any).imei ?? (result as any).name }).catch(() => {});
    return result;
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: UpdateDeviceDto, @CurrentUser() user: User, @Req() req: Request) {
    const result = await this.devicesService.update(user, id, body);
    this.audit.log({ user, ip: getIp(req) }, { action: 'update', entityType: 'device', entityId: id, entityName: (body as any).imei }).catch(() => {});
    return result;
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: User, @Req() req: Request) {
    await this.devicesService.remove(id, user);
    this.audit.log({ user, ip: getIp(req) }, { action: 'delete', entityType: 'device', entityId: id }).catch(() => {});
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post(':imei/command')
  @HttpCode(200)
  async sendCommand(
    @Param('imei') imei: string,
    @Body() body: DeviceCommandDto,
    @CurrentUser() user: User,
    @Req() req: Request,
  ) {
    const result = await this.devicesService.sendCommandByImei(user, imei, body.action);
    this.audit.log({ user, ip: getIp(req) }, { action: 'command', entityType: 'device', entityId: imei, details: { command: body.action } }).catch(() => {});
    return result;
  }
}
