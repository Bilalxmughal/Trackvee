import { ArrayMaxSize, IsArray, IsString, IsUUID, MaxLength } from 'class-validator';

export class VehicleGroupRequestDto {
  @IsString() @MaxLength(100) name: string;
  @IsArray() @ArrayMaxSize(500) @IsUUID('all', { each: true }) vehicleIds: string[];
}
