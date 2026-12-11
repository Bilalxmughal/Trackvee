import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCityDto {
  @IsString() @MinLength(1) @MaxLength(120) name: string;
  @IsOptional() @IsString() @MaxLength(120) province?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateCityDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(120) province?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
