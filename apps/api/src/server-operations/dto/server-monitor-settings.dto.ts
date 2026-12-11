import { IsInt, Max, Min } from 'class-validator';

export class ServerMonitorSettingsDto {
  @IsInt() @Min(50) @Max(99) memoryThresholdPercent: number;
  @IsInt() @Min(50) @Max(99) diskThresholdPercent: number;
  @IsInt() @Min(50) @Max(300) loadThresholdPercent: number;
  @IsInt() @Min(1) @Max(50) apiErrorThresholdPercent: number;
  @IsInt() @Min(100) @Max(60000) apiP95ThresholdMs: number;
  @IsInt() @Min(10) @Max(3600) gatewayLagThresholdSeconds: number;
  @IsInt() @Min(1) @Max(720) backupMaxAgeHours: number;
  @IsInt() @Min(50) @Max(99) dbConnectionThresholdPercent: number;
  @IsInt() @Min(1) @Max(3600) dbSlowQueryThresholdSeconds: number;
}
