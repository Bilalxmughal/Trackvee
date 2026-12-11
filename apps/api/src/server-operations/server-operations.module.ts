import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditLogsModule } from '../audit-logs/audit-logs.module.js';
import { ServerOperationsController } from './server-operations.controller.js';
import { ServerOperationsService } from './server-operations.service.js';
import { ApiRequestMetrics } from './api-request-metrics.js';
import { ApiRequestMetricsInterceptor } from './api-request-metrics.interceptor.js';

@Module({
  imports: [ConfigModule, AuditLogsModule],
  controllers: [ServerOperationsController],
  providers: [ApiRequestMetrics, ApiRequestMetricsInterceptor, ServerOperationsService, { provide: APP_INTERCEPTOR, useExisting: ApiRequestMetricsInterceptor }],
})
export class ServerOperationsModule {}
