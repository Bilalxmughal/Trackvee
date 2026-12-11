import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional,
  IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import type { DeviceStatus } from '@yotrack/types';

const IMEI_PATTERN = /^\d{10,16}$/;

export class DeviceCheckinDto {
  @IsString() @Matches(IMEI_PATTERN) imei: string;
  @IsOptional() @IsBoolean() ignition?: boolean;
  @IsOptional() @IsBoolean() externalPower?: boolean;
  @IsOptional() @IsBoolean() immobilizer?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(10_000) voltageLevel?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100) gsmSignal?: number;
}

export class DeviceImportItemDto {
  @IsString() @Matches(IMEI_PATTERN) imei: string;
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(32) simNumber?: string;
}

export class DeviceBulkImportDto {
  @IsArray() @ArrayMaxSize(5000) @ValidateNested({ each: true }) @Type(() => DeviceImportItemDto)
  items: DeviceImportItemDto[];
}

export class CreateDeviceDto {
  @IsString() @Matches(IMEI_PATTERN) imei: string;
  @IsOptional() @IsString() @MaxLength(120) name?: string | null;
  @IsOptional() @IsString() @MaxLength(32) simNumber?: string | null;
  @IsOptional() @IsUUID() cityId?: string | null;
  @IsOptional() @IsIn(['in_stock']) inventoryStatus?: 'in_stock';
}

export class UpdateDeviceDto {
  @IsOptional() @IsString() @MaxLength(120) name?: string | null;
  @IsOptional() @IsString() @MaxLength(32) simNumber?: string | null;
  @IsOptional() @IsUUID() cityId?: string | null;
  @IsOptional() @IsIn(['active', 'inactive', 'unassigned', 'offline']) status?: DeviceStatus;
  @IsOptional() @IsIn(['in_stock', 'assigned', 'maintenance', 'retired']) inventoryStatus?: 'in_stock' | 'assigned' | 'maintenance' | 'retired';
}

export class DeviceCommandDto {
  @IsIn(['immobilize', 'activate']) action: 'immobilize' | 'activate';
}
