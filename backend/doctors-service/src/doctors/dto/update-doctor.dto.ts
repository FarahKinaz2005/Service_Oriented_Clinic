import { Type } from 'class-transformer';
import {
  ArrayUnique, IsArray, IsIn, IsInt, IsNotEmpty, IsOptional, IsString,
  Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { WEEK_DAYS } from '../doctor.types.js';
import { WorkingHoursDto } from './create-doctor.dto.js';

// DTO: body of PATCH /doctors/:id. Every field is optional.
export class UpdateDoctorDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(80)
  name?: string;

  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(60)
  specialty?: string;

  @IsOptional() @IsInt() @Min(0) @Max(60)
  experienceYears?: number;

  @IsOptional() @IsString() @MaxLength(500)
  bio?: string;

  @IsOptional() @IsString()
  photoUrl?: string;

  @IsOptional() @IsArray() @ArrayUnique() @IsInt({ each: true }) @Min(1, { each: true })
  serviceIds?: number[];

  @IsOptional() @IsArray() @ArrayUnique() @IsIn(WEEK_DAYS, { each: true })
  availableDays?: string[];

  @IsOptional() @ValidateNested() @Type(() => WorkingHoursDto)
  workingHours?: WorkingHoursDto;
}
