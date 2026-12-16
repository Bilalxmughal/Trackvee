import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { User } from '../users/entities/user.entity.js';
import { AirlineAccessGuard } from './airline-access.guard.js';
import { AirlineFlightRoutesService } from './airline-flight-routes.service.js';
import { BulkImportAirlineFlightsDto, CreateAirlineFlightRouteDto, UpdateAirlineFlightRouteDto } from './dto/airline-flight-route.dto.js';

@ApiTags('airline-flight-routes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AirlineAccessGuard)
@Controller('airlines/:airlineId/flights')
export class AirlineFlightRoutesController {
  constructor(private readonly flights: AirlineFlightRoutesService) {}

  @Get()
  list(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string) {
    return this.flights.list(user, airlineId);
  }

  @Get('export')
  export(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string) {
    return this.flights.list(user, airlineId);
  }

  @Post('import')
  import(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string, @Body() body: BulkImportAirlineFlightsDto) {
    return this.flights.bulkImport(user, airlineId, body.items);
  }

  @Post()
  create(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string, @Body() body: CreateAirlineFlightRouteDto) {
    return this.flights.create(user, airlineId, body);
  }

  @Patch(':flightId')
  update(
    @CurrentUser() user: User,
    @Param('airlineId', ParseUUIDPipe) airlineId: string,
    @Param('flightId', ParseUUIDPipe) flightId: string,
    @Body() body: UpdateAirlineFlightRouteDto,
  ) {
    return this.flights.update(user, airlineId, flightId, body);
  }

  @Delete(':flightId')
  remove(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string, @Param('flightId', ParseUUIDPipe) flightId: string) {
    return this.flights.remove(user, airlineId, flightId);
  }
}
