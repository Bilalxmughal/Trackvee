import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class VehicleLoginDto {
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  plateNumber: string;

  @IsString()
  @Matches(/^\d{4}$/)
  pin: string;
}
