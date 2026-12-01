import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditLogsModule } from '../audit-logs/audit-logs.module.js';
import { InternalRolePermission } from './internal-role-permission.entity.js';
import { InternalRolePermissionsController } from './internal-role-permissions.controller.js';
import { InternalRolePermissionsService } from './internal-role-permissions.service.js';
import { InternalRolePermissionInterceptor } from './internal-role-permission.interceptor.js';
import { User } from '../users/entities/user.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([InternalRolePermission, User]), AuditLogsModule],
  providers: [InternalRolePermissionsService, { provide: APP_INTERCEPTOR, useClass: InternalRolePermissionInterceptor }],
  controllers: [InternalRolePermissionsController],
  exports: [InternalRolePermissionsService],
})
export class InternalRolePermissionsModule {}
