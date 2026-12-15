import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { User } from '../users/entities/user.entity.js';
import { AirlineAccessGuard } from './airline-access.guard.js';
import { AirlineDispatchReadinessService } from './airline-dispatch-readiness.service.js';
import { CreateAirlineDispatchRuleVersionDto, UpsertAirlineVehicleDispatchProfileDto } from './dto/dispatch-readiness.dto.js';

@ApiTags('airline-dispatch-readiness')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AirlineAccessGuard)
@Controller('airlines/:airlineId/settings')
export class AirlineDispatchReadinessController {
  constructor(private readonly readiness: AirlineDispatchReadinessService) {}

  @Get('dispatch-rules')
  listRuleVersions(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string) {
    return this.readiness.listRuleVersions(user, airlineId);
  }

  @Post('dispatch-rules')
  createRuleVersion(
    @CurrentUser() user: User,
    @Param('airlineId', ParseUUIDPipe) airlineId: string,
    @Body() body: CreateAirlineDispatchRuleVersionDto,
  ) {
    return this.readiness.createRuleVersion(user, airlineId, body);
  }

  @Get('vehicle-profiles')
  listVehicleProfiles(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string) {
    return this.readiness.listVehicleProfiles(user, airlineId);
  }

  @Put('vehicle-profiles/:vehicleId')
  upsertVehicleProfile(
    @CurrentUser() user: User,
    @Param('airlineId', ParseUUIDPipe) airlineId: string,
    @Param('vehicleId', ParseUUIDPipe) vehicleId: string,
    @Body() body: UpsertAirlineVehicleDispatchProfileDto,
  ) {
    return this.readiness.upsertVehicleProfile(user, airlineId, vehicleId, body);
  }
}
