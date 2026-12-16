import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class CreateAirlineFlightRouteDto {
  @IsString() @IsNotEmpty() @MaxLength(20) flightNumber: string;
  @IsIn(['LHE', 'ISB', 'KHI']) baseCode: 'LHE' | 'ISB' | 'KHI';
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateAirlineFlightRouteDto extends CreateAirlineFlightRouteDto {}

export class AirlineFlightImportItemDto extends CreateAirlineFlightRouteDto {
  @IsString() @IsNotEmpty() @IsIn(['Lahore', 'Islamabad', 'Karachi']) cityName: string;
  @IsOptional() @IsInt() @Min(2) @Max(10001) sourceRow?: number;
}

export class BulkImportAirlineFlightsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => AirlineFlightImportItemDto)
  items: AirlineFlightImportItemDto[];
}
