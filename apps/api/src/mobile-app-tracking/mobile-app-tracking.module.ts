import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MobileAppInstall } from './entities/mobile-app-install.entity.js';
import { MobileAppUsageEvent } from './entities/mobile-app-usage-event.entity.js';
import { MobileAppTrackingController } from './mobile-app-tracking.controller.js';
import { MobileAppTrackingService } from './mobile-app-tracking.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([MobileAppInstall, MobileAppUsageEvent])],
  controllers: [MobileAppTrackingController],
  providers: [MobileAppTrackingService],
})
export class MobileAppTrackingModule {}
