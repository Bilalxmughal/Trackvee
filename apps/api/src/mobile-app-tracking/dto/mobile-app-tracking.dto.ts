import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export const MOBILE_TRACKED_SCREENS = [
  'map', 'dashboard', 'vehicles', 'vehicle_detail', 'vehicle_history', 'vehicle_replay', 'vehicle_alerts',
  'alerts', 'reports', 'more', 'notifications', 'notification_detail', 'users', 'settings',
  'device_health', 'behavior', 'geofences', 'pois', 'support', 'scan', 'maintenance',
  'offline_maps', 'share_links', 'alert_rule', 'command_center', 'other',
] as const;

export class MobileInstallRegistrationDto {
  @IsUUID() installationId: string;
  @IsIn(['v1']) consentVersion: 'v1';
  @IsIn(['ios', 'android']) platform: 'ios' | 'android';
  @IsOptional() @IsString() @MaxLength(100) manufacturer?: string | null;
  @IsOptional() @IsString() @MaxLength(160) model?: string | null;
  @IsOptional() @IsString() @MaxLength(40) osName?: string | null;
  @IsOptional() @IsString() @MaxLength(80) osVersion?: string | null;
  @IsOptional() @IsString() @MaxLength(40) appVersion?: string | null;
  @IsOptional() @IsString() @MaxLength(40) buildVersion?: string | null;
}

export class MobileUsageConsentDto {
  @IsUUID() installationId: string;
  @IsIn(['v1']) consentVersion: 'v1';
  @IsIn([true, false]) allowed: boolean;
}

export class MobileScreenUsageEventDto {
  @IsUUID() eventId: string;
  @IsIn(MOBILE_TRACKED_SCREENS) screenKey: typeof MOBILE_TRACKED_SCREENS[number];
  @IsDateString() startedAt: string;
  @IsDateString() endedAt: string;
  @IsInt() @Min(1) @Max(21600) durationSeconds: number;
}

export class MobileScreenUsageBatchDto {
  @IsUUID() installationId: string;
  @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => MobileScreenUsageEventDto)
  events: MobileScreenUsageEventDto[];
}

export class MobileAppTrackingQueryDto {
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsUUID() organizationId?: string;
  @IsOptional() @IsIn(['ios', 'android']) platform?: 'ios' | 'android';
  @IsOptional() @IsString() @Length(1, 80) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}
