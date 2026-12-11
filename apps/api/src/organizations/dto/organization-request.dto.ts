import { IsBoolean, IsDateString, IsEmail, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateOrganizationDto {
  @IsString() @MinLength(1) @MaxLength(120) name: string;
  @IsOptional() @IsString() @MaxLength(160) companyName?: string | null;
  @IsOptional() @IsString() @MaxLength(120) pocName?: string | null;
  @IsOptional() @IsString() @MaxLength(32) contactNo?: string | null;
  @IsOptional() @IsEmail() @MaxLength(254) email?: string | null;
  @IsOptional() @IsUUID() cityId?: string | null;
  @IsOptional() @IsIn(['b2b', 'b2c']) type?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsDateString() trackingExpiresAt?: string | null;
  @IsOptional() @IsString() @MinLength(8) @MaxLength(256) password?: string;
}

export class UpdateOrganizationDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(160) companyName?: string | null;
  @IsOptional() @IsString() @MaxLength(120) pocName?: string | null;
  @IsOptional() @IsString() @MaxLength(32) contactNo?: string | null;
  @IsOptional() @IsEmail() @MaxLength(254) email?: string | null;
  @IsOptional() @IsUUID() cityId?: string | null;
  @IsOptional() @IsIn(['b2b', 'b2c']) type?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsDateString() trackingExpiresAt?: string | null;
  @IsOptional() @IsString() @MinLength(8) @MaxLength(256) password?: string;
}
