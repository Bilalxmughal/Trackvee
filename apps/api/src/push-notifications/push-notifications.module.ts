import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MobilePushToken } from '../alerts/entities/mobile-push-token.entity.js';
import { City } from '../cities/entities/city.entity.js';
import { AuditLogsModule } from '../audit-logs/audit-logs.module.js';
import { PushCampaign } from './entities/push-campaign.entity.js';
import { PushCampaignRecipient } from './entities/push-campaign-recipient.entity.js';
import { MobileNotificationsController, PushNotificationsController } from './push-notifications.controller.js';
import { PushNotificationsService } from './push-notifications.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([PushCampaign, PushCampaignRecipient, MobilePushToken, City]), AuditLogsModule],
  providers: [PushNotificationsService],
  controllers: [PushNotificationsController, MobileNotificationsController],
  exports: [PushNotificationsService],
})
export class PushNotificationsModule {}
