import { IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreatePoiDto {
  @IsString() @MaxLength(100) name: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string | null;
  @IsOptional() @IsString() @MaxLength(50) group?: string | null;
  @IsOptional() @IsString() @MaxLength(50) icon?: string;
  @IsNumber() @Min(-90) @Max(90) latitude: number;
  @IsNumber() @Min(-180) @Max(180) longitude: number;
  @IsOptional() @IsNumber() @Min(1) @Max(100_000) radius?: number;
}

export class UpdatePoiDto {
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string | null;
  @IsOptional() @IsString() @MaxLength(50) group?: string | null;
  @IsOptional() @IsString() @MaxLength(50) icon?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @IsOptional() @IsNumber() @Min(1) @Max(100_000) radius?: number;
}
