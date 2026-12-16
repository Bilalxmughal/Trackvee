import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Airline } from './entities/airline.entity.js';
import { AirlineCrew } from './entities/airline-crew.entity.js';
import { AirlineVehicle } from './entities/airline-vehicle.entity.js';
import { CrewTrip } from './entities/crew-trip.entity.js';
import { AirlineAirport } from './entities/airline-airport.entity.js';
import { AirlineDutySheetImport } from './entities/airline-duty-sheet-import.entity.js';
import { AirlineDutySheetRow } from './entities/airline-duty-sheet-row.entity.js';
import { AirlineFlightRoute } from './entities/airline-flight-route.entity.js';
import { AirlinesService } from './airlines.service.js';
import { AirlinesController } from './airlines.controller.js';
import { AirlinesPublicController } from './airlines-public.controller.js';
import { AirlineAccessGuard } from './airline-access.guard.js';
import { AuthModule } from '../auth/auth.module.js';
import { AirlineDutySheetsService } from './airline-duty-sheets.service.js';
import { AirlineDutySheetsController } from './airline-duty-sheets.controller.js';
import { AirlineDispatchReadinessController } from './airline-dispatch-readiness.controller.js';
import { AirlineDispatchReadinessService } from './airline-dispatch-readiness.service.js';
import { AirlineFlightRoutesController } from './airline-flight-routes.controller.js';
import { AirlineFlightRoutesService } from './airline-flight-routes.service.js';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([Airline, AirlineCrew, AirlineVehicle, CrewTrip, AirlineAirport, AirlineDutySheetImport, AirlineDutySheetRow, AirlineFlightRoute]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: config.get<string>('JWT_EXPIRES_IN', '8h') },
      }),
    }),
  ],
  providers: [AirlinesService, AirlineDutySheetsService, AirlineDispatchReadinessService, AirlineFlightRoutesService, AirlineAccessGuard],
  controllers: [AirlinesController, AirlinesPublicController, AirlineDutySheetsController, AirlineDispatchReadinessController, AirlineFlightRoutesController],
  exports: [AirlinesService],
})
export class AirlinesModule {}
