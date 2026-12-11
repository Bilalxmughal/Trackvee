import { IsArray, IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength, Matches, ArrayMaxSize } from 'class-validator';
import type { Alert } from '../entities/alert.entity.js';

export class AlertRequestDto {
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsIn(['over_speed', 'idle', 'ignition_on', 'ignition_off', 'power_cut', 'low_battery', 'no_gps', 'offline', 'tow', 'over_parking', 'geofence', 'poi', 'low_score', 'speed_zone', 'maintenance']) type?: Alert['type'];
  @IsOptional() @IsObject() config?: Record<string, unknown>;
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsString({ each: true }) @Matches(/^\d{10,16}$/, { each: true }) vehicleImeis?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsString({ each: true }) @Matches(/^\d{10,16}$/, { each: true }) excludedVehicleImeis?: string[];
  @IsOptional() @IsObject() schedule?: Record<string, unknown> | null;
  @IsOptional() @IsObject() notifications?: Record<string, unknown>;
}
