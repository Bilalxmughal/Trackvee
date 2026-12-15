import { IsBoolean, IsDateString, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateAirlineDispatchRuleVersionDto {
  @IsIn(['LHE', 'ISB', 'KHI']) baseCode: 'LHE' | 'ISB' | 'KHI';
  @IsString() @MaxLength(64) timezone: string;
  @IsInt() @Min(0) @Max(720) reportingOffsetMinutes: number;
  @IsInt() @Min(0) @Max(720) pickupOffsetMinutes: number;
  @IsInt() @Min(0) @Max(360) crewWaitMinutes: number;
  @IsInt() @Min(0) @Max(360) travelBufferMinutes: number;
  @IsBoolean() foCpClubbingEnabled: boolean;
  @IsDateString({ strict: true }) effectiveFrom: string;
}

export class UpsertAirlineVehicleDispatchProfileDto {
  @IsInt() @Min(1) @Max(100) passengerCapacity: number;
  @IsInt() @Min(0) @Max(200) luggageCapacityPieces: number;
  @IsInt() @Min(1) @Max(100) maxCrewPerRide: number;
  @IsBoolean() crewSharingAllowed: boolean;
}

export class CreateAirlineDispatchDriverDto {
  @IsOptional() @IsString() @MaxLength(64) driverCode?: string;
  @IsString() @IsNotEmpty() @MaxLength(120) name: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsInt() @Min(0) @Max(2880) minimumRestMinutes: number;
}

export class UpdateAirlineDispatchDriverDto extends CreateAirlineDispatchDriverDto {
  @IsBoolean() active: boolean;
}

export class CreateAirlineDispatchWindowDto {
  @IsDateString() startsAt: string;
  @IsDateString() endsAt: string;
  @IsIn(['available', 'unavailable']) windowType: 'available' | 'unavailable';
  @IsOptional() @IsString() @MaxLength(240) reason?: string;
}

export class CreateAirlineAdHocResourceDto {
  @IsString() @IsNotEmpty() @MaxLength(120) supplierName: string;
  @IsString() @IsNotEmpty() @MaxLength(120) vehicleName: string;
  @IsString() @IsNotEmpty() @MaxLength(32) registrationNumber: string;
  @IsInt() @Min(1) @Max(100) passengerCapacity: number;
  @IsInt() @Min(0) @Max(200) luggageCapacityPieces: number;
  @IsInt() @Min(1) @Max(100) maxCrewPerRide: number;
  @IsBoolean() crewSharingAllowed: boolean;
  @IsString() @IsNotEmpty() @MaxLength(120) driverName: string;
  @IsString() @IsNotEmpty() @MaxLength(30) driverPhone: string;
  @IsDateString() startsAt: string;
  @IsDateString() endsAt: string;
  @IsString() @IsNotEmpty() @MaxLength(500) requestReason: string;
}

export class DecideAirlineAdHocResourceDto {
  @IsIn(['approve', 'reject']) decision: 'approve' | 'reject';
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
