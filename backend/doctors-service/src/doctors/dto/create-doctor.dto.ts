import { Type } from 'class-transformer';
import {
  ArrayUnique, IsArray, IsIn, IsInt, IsNotEmpty, IsOptional, IsString,
  Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { WEEK_DAYS } from '../doctor.types.js';

export class WorkingHoursDto {
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'start must be HH:mm' })
  start: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'end must be HH:mm' })
  end: string;
}

// DTO: the body of POST /doctors. ValidationPipe checks every rule below.
export class CreateDoctorDto {
  @IsString() @IsNotEmpty() @MaxLength(80)
  name: string;

  @IsString() @IsNotEmpty() @MaxLength(60)
  specialty: string;

  @IsInt() @Min(0) @Max(60)
  experienceYears: number;

  @IsOptional() @IsString() @MaxLength(500)
  bio?: string;

  @IsOptional() @IsString()
  photoUrl?: string;

  @IsArray() @ArrayUnique() @IsInt({ each: true }) @Min(1, { each: true })
  serviceIds: number[];

  @IsArray() @ArrayUnique() @IsIn(WEEK_DAYS, { each: true })
  availableDays: string[];

  @ValidateNested() @Type(() => WorkingHoursDto)
  workingHours: WorkingHoursDto;
}
