import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { User } from '../users/entities/user.entity.js';
import { AirlineAccessGuard } from './airline-access.guard.js';
import { AirlineDispatchReadinessService } from './airline-dispatch-readiness.service.js';
import {
  CreateAirlineAdHocResourceDto, CreateAirlineDispatchDriverDto, CreateAirlineDispatchRuleVersionDto,
  CreateAirlineDispatchWindowDto, DecideAirlineAdHocResourceDto, UpdateAirlineDispatchDriverDto,
  UpsertAirlineVehicleDispatchProfileDto,
} from './dto/dispatch-readiness.dto.js';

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

  @Get('drivers')
  listDrivers(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string) {
    return this.readiness.listDrivers(user, airlineId);
  }

  @Post('drivers')
  createDriver(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string, @Body() body: CreateAirlineDispatchDriverDto) {
    return this.readiness.createDriver(user, airlineId, body);
  }

  @Patch('drivers/:driverId')
  updateDriver(
    @CurrentUser() user: User,
    @Param('airlineId', ParseUUIDPipe) airlineId: string,
    @Param('driverId', ParseUUIDPipe) driverId: string,
    @Body() body: UpdateAirlineDispatchDriverDto,
  ) {
    return this.readiness.updateDriver(user, airlineId, driverId, body);
  }

  @Post('drivers/:driverId/windows')
  createDriverWindow(
    @CurrentUser() user: User,
    @Param('airlineId', ParseUUIDPipe) airlineId: string,
    @Param('driverId', ParseUUIDPipe) driverId: string,
    @Body() body: CreateAirlineDispatchWindowDto,
  ) {
    return this.readiness.createDriverWindow(user, airlineId, driverId, body);
  }

  @Delete('drivers/:driverId/windows/:windowId')
  deleteDriverWindow(
    @CurrentUser() user: User,
    @Param('airlineId', ParseUUIDPipe) airlineId: string,
    @Param('driverId', ParseUUIDPipe) driverId: string,
    @Param('windowId', ParseUUIDPipe) windowId: string,
  ) {
    return this.readiness.deleteDriverWindow(user, airlineId, driverId, windowId);
  }

  @Get('vehicle-windows')
  listVehicleWindows(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string) {
    return this.readiness.listVehicleWindows(user, airlineId);
  }

  @Post('vehicles/:vehicleId/windows')
  createVehicleWindow(
    @CurrentUser() user: User,
    @Param('airlineId', ParseUUIDPipe) airlineId: string,
    @Param('vehicleId', ParseUUIDPipe) vehicleId: string,
    @Body() body: CreateAirlineDispatchWindowDto,
  ) {
    return this.readiness.createVehicleWindow(user, airlineId, vehicleId, body);
  }

  @Delete('vehicles/:vehicleId/windows/:windowId')
  deleteVehicleWindow(
    @CurrentUser() user: User,
    @Param('airlineId', ParseUUIDPipe) airlineId: string,
    @Param('vehicleId', ParseUUIDPipe) vehicleId: string,
    @Param('windowId', ParseUUIDPipe) windowId: string,
  ) {
    return this.readiness.deleteVehicleWindow(user, airlineId, vehicleId, windowId);
  }

  @Get('ad-hoc-resources')
  listAdHocResources(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string) {
    return this.readiness.listAdHocResources(user, airlineId);
  }

  @Post('ad-hoc-resources')
  createAdHocResource(
    @CurrentUser() user: User,
    @Param('airlineId', ParseUUIDPipe) airlineId: string,
    @Body() body: CreateAirlineAdHocResourceDto,
  ) {
    return this.readiness.createAdHocResource(user, airlineId, body);
  }

  @Patch('ad-hoc-resources/:resourceId/decision')
  decideAdHocResource(
    @CurrentUser() user: User,
    @Param('airlineId', ParseUUIDPipe) airlineId: string,
    @Param('resourceId', ParseUUIDPipe) resourceId: string,
    @Body() body: DecideAirlineAdHocResourceDto,
  ) {
    return this.readiness.decideAdHocResource(user, airlineId, resourceId, body);
  }

  @Delete('ad-hoc-resources/:resourceId')
  deletePendingAdHocResource(
    @CurrentUser() user: User,
    @Param('airlineId', ParseUUIDPipe) airlineId: string,
    @Param('resourceId', ParseUUIDPipe) resourceId: string,
  ) {
    return this.readiness.deletePendingAdHocResource(user, airlineId, resourceId);
  }
}
