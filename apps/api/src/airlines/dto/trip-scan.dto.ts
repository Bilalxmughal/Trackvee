import { Type } from 'class-transformer';
import {
  IsDateString, IsInt, IsNumber, IsOptional, IsString, IsUUID,
  Max, MaxLength, Min, ValidateNested,
} from 'class-validator';

export class ScannerLocationDto {
  @IsNumber() @Min(-90) @Max(90) latitude: number;
  @IsNumber() @Min(-180) @Max(180) longitude: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100_000) accuracy?: number | null;
  @IsInt() @Min(0) timestamp: number;
}

export class CrewCheckinDto {
  @IsString() @MaxLength(100) nfcUid: string;
  @IsUUID() vehicleId: string;
  @IsOptional() @IsString() @MaxLength(32) flightNumber?: string;
  @IsOptional() @IsDateString() flightDate?: string;
  @IsOptional() @IsInt() @Min(0) @Max(1000) passengerCount?: number;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @ValidateNested() @Type(() => ScannerLocationDto) location?: ScannerLocationDto;
}

export class CrewCheckoutDto {
  @IsString() @MaxLength(100) nfcUid: string;
  @IsOptional() @ValidateNested() @Type(() => ScannerLocationDto) location?: ScannerLocationDto;
}
