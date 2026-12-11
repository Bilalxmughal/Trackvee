import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { INTERNAL_STAFF_ROLES } from '@yotrack/types';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { User } from '../users/entities/user.entity.js';
import { PushNotificationsService } from './push-notifications.service.js';
import { CreatePushCampaignDto, PreviewPushAudienceDto } from './dto/push-campaign-request.dto.js';

@ApiTags('push-notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...INTERNAL_STAFF_ROLES)
@Controller('push-notifications')
export class PushNotificationsController {
  constructor(private readonly service: PushNotificationsService) {}

  @Get('audience/options')
  audienceOptions(
    @Query('citySearch') citySearch?: string,
    @Query('clientSearch') clientSearch?: string,
    @Query('userSearch') userSearch?: string,
    @Query('cityIds') cityIds?: string,
    @Query('clientIds') clientIds?: string,
    @Query('organizationType') organizationType?: string,
  ) {
    return this.service.audienceOptions({ citySearch, clientSearch, userSearch, cityIds, clientIds, organizationType });
  }

  @Post('audience/preview')
  previewAudience(@Body() body: PreviewPushAudienceDto) {
    return this.service.previewAudience(body?.target);
  }

  @Get()
  listCampaigns() {
    return this.service.listCampaigns();
  }

  @Get('export')
  exportCampaigns() {
    return this.service.listCampaigns();
  }

  @Post()
  createCampaign(@CurrentUser() user: User, @Body() body: CreatePushCampaignDto) {
    return this.service.createCampaign(user, body ?? {});
  }

  @Get(':id/report')
  campaignReport(@Param('id') id: string) {
    return this.service.campaignReport(id);
  }

  @Get(':id/report/export')
  exportCampaignReport(@Param('id') id: string) {
    return this.service.campaignReport(id);
  }

  @Patch(':id/cancel')
  cancelCampaign(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.cancelCampaign(user, id);
  }
}

@ApiTags('mobile-notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('mobile-notifications')
export class MobileNotificationsController {
  constructor(private readonly service: PushNotificationsService) {}

  @Get('unread-count')
  unreadCount(@CurrentUser() user: User) {
    return this.service.unreadCount(user).then(count => ({ count }));
  }

  @Get()
  list(@CurrentUser() user: User, @Query('unreadOnly') unreadOnly?: string, @Query('limit') limit?: string) {
    return this.service.mobileInbox(user, unreadOnly === 'true', limit ? Number(limit) : 100);
  }

  @Post('read-all')
  markAllRead(@CurrentUser() user: User) {
    return this.service.markAllRead(user);
  }

  @Post(':id/open')
  open(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.openMobileNotification(user, id);
  }
}
