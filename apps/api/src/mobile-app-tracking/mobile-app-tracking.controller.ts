import { Controller, ForbiddenException, Get, Param, Post, Query, UseGuards, Body } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { INTERNAL_STAFF_ROLES, type InternalStaffRole } from '@yotrack/types';
import { User } from '../users/entities/user.entity.js';
import { MobileAppTrackingQueryDto, MobileInstallRegistrationDto, MobileScreenUsageBatchDto, MobileUsageConsentDto } from './dto/mobile-app-tracking.dto.js';
import { MobileAppTrackingService } from './mobile-app-tracking.service.js';

@ApiTags('mobile-app-tracking')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('mobile-app-tracking')
export class MobileAppTrackingController {
  constructor(private readonly service: MobileAppTrackingService) {}

  @Post('install')
  registerInstall(@CurrentUser() user: User, @Body() dto: MobileInstallRegistrationDto) {
    return this.service.registerInstall(user, dto);
  }

  @Post('events')
  recordEvents(@CurrentUser() user: User, @Body() dto: MobileScreenUsageBatchDto) {
    return this.service.recordScreenEvents(user, dto);
  }

  @Post('consent')
  updateConsent(@CurrentUser() user: User, @Body() dto: MobileUsageConsentDto) {
    return this.service.updateConsent(user, dto);
  }

  @Get('admin/summary')
  getSummary(@CurrentUser() user: User, @Query() query: MobileAppTrackingQueryDto) {
    this.assertInternal(user);
    return this.service.getSummary(query);
  }

  @Get('admin/installs')
  listInstalls(@CurrentUser() user: User, @Query() query: MobileAppTrackingQueryDto) {
    this.assertInternal(user);
    return this.service.listInstalls(query);
  }

  @Get('admin/screens')
  screenUsage(@CurrentUser() user: User, @Query() query: MobileAppTrackingQueryDto) {
    this.assertInternal(user);
    return this.service.getScreenUsage(query);
  }

  @Get('admin/installs/:id')
  installUsage(@CurrentUser() user: User, @Param('id') id: string, @Query() query: MobileAppTrackingQueryDto) {
    this.assertInternal(user);
    return this.service.getInstallUsage(id, query);
  }

  private assertInternal(user: User): void {
    if (!INTERNAL_STAFF_ROLES.includes(user.role as InternalStaffRole)) throw new ForbiddenException();
  }
}
