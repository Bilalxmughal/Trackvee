import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsOptional, IsString, IsUUID,
  MaxLength, ValidateNested,
} from 'class-validator';

export class PushAudienceDto {
  @IsIn(['all', 'users', 'cities', 'clients', 'organization_type', 'filters'])
  mode: 'all' | 'users' | 'cities' | 'clients' | 'organization_type' | 'filters';

  @IsOptional() @IsIn(['b2b', 'b2c']) organizationType?: 'b2b' | 'b2c';
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsUUID('all', { each: true }) ids?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsUUID('all', { each: true }) cityIds?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsUUID('all', { each: true }) clientIds?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsUUID('all', { each: true }) userIds?: string[];
}

export class PreviewPushAudienceDto {
  @ValidateNested() @Type(() => PushAudienceDto) target: PushAudienceDto;
}

export class CreatePushCampaignDto {
  @IsString() @MaxLength(120) subject: string;
  @IsString() @MaxLength(5000) body: string;
  @ValidateNested() @Type(() => PushAudienceDto) target: PushAudienceDto;
  @IsOptional() @IsDateString() @MaxLength(40) scheduledAt?: string;
  @IsOptional() @IsBoolean() sendNow?: boolean;
}
