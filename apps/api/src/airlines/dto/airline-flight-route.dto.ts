import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateAirlineFlightRouteDto {
  @IsString() @IsNotEmpty() @MaxLength(20) flightNumber: string;
  @IsIn(['LHE', 'ISB', 'KHI']) baseCode: 'LHE' | 'ISB' | 'KHI';
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateAirlineFlightRouteDto extends CreateAirlineFlightRouteDto {}
