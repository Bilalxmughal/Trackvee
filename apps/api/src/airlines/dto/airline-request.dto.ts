import {
  ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsIn, IsNumber, IsOptional, IsString, IsUUID, Matches,
  Max, MaxLength, Min, MinLength, ValidateIf,
} from 'class-validator';

export class DeleteCrewTripsDto {
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(100) @ArrayUnique() @IsUUID('4', { each: true })
  tripIds: string[];
}

export class CreateAirlineDto {
  @IsString() @MinLength(1) @MaxLength(100) name: string;
  @IsOptional() @IsUUID() organizationId?: string | null;
  @IsOptional() @IsUUID() cityId?: string | null;
  @IsOptional() @IsString() @MaxLength(10) iataCode?: string | null;
  @IsOptional() @IsString() @MaxLength(100) contactPerson?: string | null;
  @IsOptional() @IsString() @MaxLength(30) contactPhone?: string | null;
  @IsOptional() @IsString() @MaxLength(5_000_000) logoData?: string | null;
}

export class UpdateAirlineDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) name?: string;
  @IsOptional() @IsUUID() organizationId?: string | null;
  @IsOptional() @IsUUID() cityId?: string | null;
  @IsOptional() @IsString() @MaxLength(10) iataCode?: string | null;
  @IsOptional() @IsString() @MaxLength(100) contactPerson?: string | null;
  @IsOptional() @IsString() @MaxLength(30) contactPhone?: string | null;
  @IsOptional() @IsString() @MaxLength(5_000_000) logoData?: string | null;
}

export class CreateAirlineCrewDto {
  @IsString() @MinLength(1) @MaxLength(100)
  airlineCrewId: string;
  @IsString() @MinLength(1) @MaxLength(100) name: string;
  @IsOptional() @IsUUID() cityId?: string | null;
  @IsOptional() @IsString() @MaxLength(100) designation?: string | null;
  @IsOptional() @IsString() @MaxLength(200) stopName?: string | null;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) stopLat?: number | null;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) stopLng?: number | null;
  @IsOptional() @IsString() @MaxLength(100) nfcCardUid?: string | null;
  @IsOptional() @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @IsIn(['active', 'inactive']) status?: string;
}

export class UpdateAirlineCrewDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsString() @MinLength(1) @MaxLength(100)
  airlineCrewId?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) name?: string;
  @IsOptional() @IsUUID() cityId?: string | null;
  @IsOptional() @IsString() @MaxLength(100) designation?: string | null;
  @IsOptional() @IsString() @MaxLength(200) stopName?: string | null;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) stopLat?: number | null;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) stopLng?: number | null;
  @IsOptional() @IsString() @MaxLength(100) nfcCardUid?: string | null;
  @IsOptional() @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @IsIn(['active', 'inactive']) status?: string;
}

export class SetVehiclePinDto {
  @IsString() @Matches(/^\d{4}$/)
  pin: string;
}

export class CreateAirportDto {
  @IsString() @MinLength(1) @MaxLength(200) name: string;
  @IsOptional() @IsString() @MaxLength(10) iataCode?: string | null;
  @IsOptional() @IsUUID() cityId?: string | null;
  @IsNumber() @Min(-90) @Max(90) lat: number;
  @IsNumber() @Min(-180) @Max(180) lng: number;
}

export class UpdateAirportDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) name?: string;
  @IsOptional() @IsString() @MaxLength(10) iataCode?: string | null;
  @IsOptional() @IsUUID() cityId?: string | null;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) lat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) lng?: number;
}
