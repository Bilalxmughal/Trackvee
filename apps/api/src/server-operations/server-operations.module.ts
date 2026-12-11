import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuditLogsModule } from '../audit-logs/audit-logs.module.js';
import { ServerOperationsController } from './server-operations.controller.js';
import { ServerOperationsService } from './server-operations.service.js';

@Module({
  imports: [ConfigModule, AuditLogsModule],
  controllers: [ServerOperationsController],
  providers: [ServerOperationsService],
})
export class ServerOperationsModule {}
