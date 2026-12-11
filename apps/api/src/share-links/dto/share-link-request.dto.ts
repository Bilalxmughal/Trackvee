import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsOptional, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';

export class ShareScheduleDto {
  @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) start: string;
  @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) end: string;
}

export class CreateShareLinkDto {
  @IsString() @MaxLength(100) name: string;
  @IsString() @Matches(/^\d{10,16}$/) imei: string;
  @IsOptional() @IsDateString() expiresAt?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(64) @ValidateNested({ each: true }) @Type(() => ShareScheduleDto) schedules?: ShareScheduleDto[] | null;
  @IsOptional() @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) scheduleStart?: string | null;
  @IsOptional() @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) scheduleEnd?: string | null;
}

export class UpdateShareLinkDto {
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsOptional() @IsDateString() expiresAt?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(64) @ValidateNested({ each: true }) @Type(() => ShareScheduleDto) schedules?: ShareScheduleDto[] | null;
  @IsOptional() @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) scheduleStart?: string | null;
  @IsOptional() @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) scheduleEnd?: string | null;
}
