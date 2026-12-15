import { IsBoolean, IsDateString, IsIn, IsInt, IsString, Max, MaxLength, Min } from 'class-validator';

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
