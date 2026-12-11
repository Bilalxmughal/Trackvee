import { IsBoolean, IsDateString, IsInt, IsNumber, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class IngestTelemetryDto {
  @IsString() @Matches(/^\d{10,16}$/) imei: string;
  @IsDateString() @MaxLength(40) timestamp: string;
  @IsNumber() @Min(-90) @Max(90) latitude: number;
  @IsNumber() @Min(-180) @Max(180) longitude: number;
  @IsNumber() @Min(0) @Max(500) speedKmh: number;
  @IsNumber() @Min(0) @Max(360) heading: number;
  @IsBoolean() gpsValid: boolean;
  @IsInt() @Min(0) @Max(64) satellites: number;
  @IsOptional() @IsNumber() @Min(-1000) @Max(100_000) altitude?: number | null;
  @IsOptional() @IsBoolean() ignition?: boolean | null;
  @IsOptional() @IsBoolean() externalPower?: boolean | null;
  @IsOptional() @IsBoolean() immobilizer?: boolean | null;
  @IsOptional() @IsInt() @Min(0) @Max(10_000) voltageLevel?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(100) gsmSignal?: number | null;
  @IsOptional() @IsObject() raw?: Record<string, unknown> | null;
}
