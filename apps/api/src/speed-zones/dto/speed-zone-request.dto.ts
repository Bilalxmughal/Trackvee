import { IsIn, IsNumber, IsObject, IsOptional, IsString, Max, MaxLength, Min, Matches } from 'class-validator';
import type { SpeedZone } from '../entities/speed-zone.entity.js';

export class CreateSpeedZoneDto {
  @IsString() @MaxLength(100) name: string;
  @IsIn(['circle', 'polygon']) type: 'circle' | 'polygon';
  @IsObject() coordinates: SpeedZone['coordinates'];
  @IsOptional() @IsNumber() @Min(1) @Max(300) speedLimit?: number;
  @IsOptional() @IsString() @Matches(/^#[0-9a-fA-F]{6}$/) color?: string;
}

export class UpdateSpeedZoneDto {
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsOptional() @IsIn(['circle', 'polygon']) type?: 'circle' | 'polygon';
  @IsOptional() @IsObject() coordinates?: SpeedZone['coordinates'];
  @IsOptional() @IsNumber() @Min(1) @Max(300) speedLimit?: number;
  @IsOptional() @IsString() @Matches(/^#[0-9a-fA-F]{6}$/) color?: string;
}
