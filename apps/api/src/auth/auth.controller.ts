import { Controller, Post, Get, Body, UseGuards, HttpCode, HttpStatus, Param, Req, UnauthorizedException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshDto } from './dto/refresh.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { User } from '../users/entities/user.entity.js';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { LoginAttemptLimiter } from './login-attempt-limiter.js';

function getIp(req: Request): string { return (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || ''; }

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private audit: AuditLogsService,
    private loginAttempts: LoginAttemptLimiter,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    this.loginAttempts.assertAllowed('account', dto.email);
    try {
      const result = await this.authService.login(dto);
      this.loginAttempts.recordSuccess('account', dto.email);
      this.audit.log(
        { ip: getIp(req) },
        { action: 'login', entityType: 'session', entityName: dto.email, status: 'success' },
      ).catch(() => {});
      return result;
    } catch (err) {
      if (err instanceof UnauthorizedException) this.loginAttempts.recordFailure('account', dto.email);
      this.audit.log(
        { ip: getIp(req) },
        { action: 'login', entityType: 'session', entityName: dto.email, status: 'failed', details: { reason: 'invalid credentials' } },
      ).catch(() => {});
      throw err;
    }
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() body: RefreshDto) {
    return this.authService.refresh(body.refreshToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  me(@CurrentUser() user: User) {
    return this.authService.me(user.id);
  }

  @Post('impersonate/:userId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  impersonate(@Param('userId') userId: string, @Req() req: any) {
    return this.authService.impersonate(userId, req.user);
  }
}
