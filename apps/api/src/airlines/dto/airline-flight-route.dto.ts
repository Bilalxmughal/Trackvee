import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, Length, MaxLength, Matches } from 'class-validator';

export class CreateAirlineFlightRouteDto {
  @IsString() @IsNotEmpty() @MaxLength(20) flightNumber: string;
  @IsString() @Length(3, 3) @Matches(/^[A-Za-z0-9]{3}$/) originCode: string;
  @IsString() @Length(3, 3) @Matches(/^[A-Za-z0-9]{3}$/) destinationCode: string;
  @IsIn(['LHE', 'ISB', 'KHI']) baseCode: 'LHE' | 'ISB' | 'KHI';
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateAirlineFlightRouteDto extends CreateAirlineFlightRouteDto {}
