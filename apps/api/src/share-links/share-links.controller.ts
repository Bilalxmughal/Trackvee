import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, HttpCode } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { ShareLinksService } from './share-links.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { User } from '../users/entities/user.entity.js';
import { OrgPermissionsService } from '../org-permissions/org-permissions.service.js';
import { RolePortalPermissionsService } from '../role-portal-permissions/role-portal-permissions.service.js';
import { assertClientFeatureAccess, INTERNAL_ROLES } from '../org-permissions/client-feature-access.js';

@ApiTags('share-links')
@Controller('share-links')
export class ShareLinksController {
  constructor(
    private service: ShareLinksService,
    private orgPermissions: OrgPermissionsService,
    private rolePermissions: RolePortalPermissionsService,
  ) {}

  @Get('public/:token')
  getPublic(@Param('token') token: string, @Query('track') track?: string) {
    return this.service.getLiveData(token, track === '1');
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(@CurrentUser() user: User) {
    await this.assertAccess(user, 'view');
    return this.service.findAll(user);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post()
  async create(@CurrentUser() user: User, @Body() body: { name: string; imei: string; expiresAt?: string | null; schedules?: Array<{ start: string; end: string }> | null; scheduleStart?: string | null; scheduleEnd?: string | null }) {
    await this.assertAccess(user, 'add');
    return this.service.create(user, body);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  async update(@Param('id') id: string, @CurrentUser() user: User, @Body() body: { name?: string; expiresAt?: string | null; isActive?: boolean; schedules?: Array<{ start: string; end: string }> | null; scheduleStart?: string | null; scheduleEnd?: string | null }) {
    await this.assertAccess(user, 'edit');
    return this.service.update(id, user, body);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id') id: string, @CurrentUser() user: User) {
    await this.assertAccess(user, 'delete');
    return this.service.remove(id, user);
  }

  private async assertAccess(user: User, action: 'view' | 'add' | 'edit' | 'delete'): Promise<void> {
    if (!INTERNAL_ROLES.has(user.role)) await assertClientFeatureAccess(user, 'share-links', action, this.orgPermissions, this.rolePermissions);
  }
}
