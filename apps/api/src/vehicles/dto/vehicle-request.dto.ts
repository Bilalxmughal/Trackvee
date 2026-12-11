import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';

const VEHICLE_TYPES = ['car', 'motorcycle', 'truck', 'van', 'bus', 'other'] as const;

export class VehicleProfileDto {
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(32) licensePlate?: string | null;
  @IsOptional() @IsString() @MaxLength(80) make?: string | null;
  @IsOptional() @IsString() @MaxLength(80) model?: string | null;
  @IsOptional() @Transform(({ value }) => value == null ? null : Number(value)) @IsInt() @Min(1950) @Max(2200) year?: number | null;
  @IsOptional() @IsIn(VEHICLE_TYPES) type?: typeof VEHICLE_TYPES[number];
  @IsOptional() @IsUUID() organizationId?: string | null;
  @IsOptional() @IsUUID() cityId?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateVehicleDto extends VehicleProfileDto {
  @IsOptional() @IsNumber() @Min(0) odometerKm?: number;
}

export class UpdateVehicleDto extends VehicleProfileDto {}

export class VehicleImportItemDto {
  @IsString() @MaxLength(32) licensePlate: string;
  @IsOptional() @IsString() @MaxLength(80) make?: string;
  @IsOptional() @IsString() @MaxLength(80) model?: string;
  @IsOptional() @Transform(({ value }) => value == null ? null : Number(value)) @IsInt() @Min(1950) @Max(2200) year?: number;
}

export class VehicleBulkImportDto {
  @IsArray() @ArrayMaxSize(5000) @ValidateNested({ each: true }) @Type(() => VehicleImportItemDto)
  items: VehicleImportItemDto[];
}

export class VehicleLifecycleDto {
  @IsIn(['active', 'expired', 'archived']) lifecycleStatus: 'active' | 'expired' | 'archived';
  @IsOptional() @IsDateString() expiresAt?: string | null;
}

export class VehicleDeviceAssignmentDto {
  @IsOptional() @IsUUID() deviceId: string | null;
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
  @IsOptional() @IsNumber() @Min(0) odometerKm?: number | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class SetVehicleOdometerDto {
  @Type(() => Number) @IsNumber() @Min(0) odometerKm: number;
}

export class VehicleCommandDto {
  @IsIn(['immobilize', 'activate']) action: 'immobilize' | 'activate';
}
