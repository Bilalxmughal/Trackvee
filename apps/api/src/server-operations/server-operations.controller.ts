import { Controller, Get, Patch, Post, Query, Req, Body, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { INTERNAL_STAFF_ROLES } from '@yotrack/types';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { User } from '../users/entities/user.entity.js';
import { ServerOperationsService } from './server-operations.service.js';
import { ServerMonitorSettingsDto } from './dto/server-monitor-settings.dto.js';

@ApiTags('server-operations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...INTERNAL_STAFF_ROLES)
@Controller('server-operations')
export class ServerOperationsController {
  constructor(
    private readonly service: ServerOperationsService,
    private readonly audit: AuditLogsService,
  ) {}

  @Get('overview')
  getOverview() {
    return this.service.getOverview();
  }

  @Get('deployments')
  getDeployments() {
    return this.service.getDeployments();
  }

  @Get('metrics')
  getMetricHistory(@Query('range') range = '24h') {
    return this.service.getMetricHistory(range);
  }

  @Get('monitoring-settings')
  getMonitoringSettings() {
    return this.service.getMonitoringSettings();
  }

  @Patch('monitoring-settings')
  async updateMonitoringSettings(@Body() settings: ServerMonitorSettingsDto, @CurrentUser() user: User, @Req() req: Request) {
    const saved = await this.service.updateMonitoringSettings(settings);
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || '';
    await this.audit.log({ user, ip }, {
      action: 'update', entityType: 'server-operation', entityId: 'monitor-settings',
      entityName: 'Server monitoring thresholds', details: { ...saved },
    });
    return saved;
  }

  @Get('alerts')
  getMonitorAlerts() {
    return this.service.getMonitorAlerts();
  }

  @Post('deploy-api')
  async deployApi(@CurrentUser() user: User, @Req() req: Request) {
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || '';
    try {
      const result = await this.service.dispatchApiDeploy();
      await this.audit.log({ user, ip }, {
        action: 'command', entityType: 'server-operation', entityId: 'deploy-api',
        entityName: 'Deploy API and run pending migrations',
        details: { workflow: 'deploy.yml', ref: 'main', accepted: true },
      });
      return result;
    } catch (error) {
      await this.audit.log({ user, ip }, {
        action: 'command', entityType: 'server-operation', entityId: 'deploy-api',
        entityName: 'Deploy API and run pending migrations',
        details: { workflow: 'deploy.yml', ref: 'main', accepted: false }, status: 'failed',
      });
      throw error;
    }
  }
}
