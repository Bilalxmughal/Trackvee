import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Alert } from './entities/alert.entity.js';
import { AlertLog } from './entities/alert-log.entity.js';
import { MobilePushToken } from './entities/mobile-push-token.entity.js';
import { NotificationSound } from './entities/notification-sound.entity.js';
import { User } from '../users/entities/user.entity.js';
import { AlertsService } from './alerts.service.js';
import { NotificationSoundsService } from './notification-sounds.service.js';
import { AlertsController } from './alerts.controller.js';
import { AuditLogsModule } from '../audit-logs/audit-logs.module.js';
import { DevicesModule } from '../devices/devices.module.js';
import { OrgPermissionsModule } from '../org-permissions/org-permissions.module.js';
import { RolePortalPermissionsModule } from '../role-portal-permissions/role-portal-permissions.module.js';
import { PushNotificationsModule } from '../push-notifications/push-notifications.module.js';
import { Device } from '../devices/entities/device.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Alert, AlertLog, MobilePushToken, NotificationSound, User, Device]), AuditLogsModule, DevicesModule, OrgPermissionsModule, RolePortalPermissionsModule, PushNotificationsModule],
  providers: [AlertsService, NotificationSoundsService],
  controllers: [AlertsController],
  exports: [AlertsService],
})
export class AlertsModule {}
