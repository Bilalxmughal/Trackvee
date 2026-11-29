import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ShareLink } from './entities/share-link.entity.js';
import { ShareLinksService } from './share-links.service.js';
import { ShareLinksController } from './share-links.controller.js';
import { TelemetryModule } from '../telemetry/telemetry.module.js';
import { DevicesModule } from '../devices/devices.module.js';
import { OrgPermissionsModule } from '../org-permissions/org-permissions.module.js';
import { RolePortalPermissionsModule } from '../role-portal-permissions/role-portal-permissions.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([ShareLink]), TelemetryModule, DevicesModule, OrgPermissionsModule, RolePortalPermissionsModule],
  providers: [ShareLinksService],
  controllers: [ShareLinksController],
})
export class ShareLinksModule {}
