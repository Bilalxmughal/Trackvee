import { IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import type { Geofence } from '../entities/geofence.entity.js';

export class CreateGeofenceDto {
  @IsString() @MaxLength(100) name: string;
  @IsIn(['circle', 'polygon']) type: 'circle' | 'polygon';
  @IsObject() coordinates: Geofence['coordinates'];
  @IsOptional() @IsString() @MaxLength(7) color?: string;
  @IsOptional() @IsBoolean() triggerOnEnter?: boolean;
  @IsOptional() @IsBoolean() triggerOnExit?: boolean;
}

export class UpdateGeofenceDto {
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsOptional() @IsIn(['circle', 'polygon']) type?: 'circle' | 'polygon';
  @IsOptional() @IsObject() coordinates?: Geofence['coordinates'];
  @IsOptional() @IsString() @MaxLength(7) color?: string;
  @IsOptional() @IsBoolean() triggerOnEnter?: boolean;
  @IsOptional() @IsBoolean() triggerOnExit?: boolean;
}
