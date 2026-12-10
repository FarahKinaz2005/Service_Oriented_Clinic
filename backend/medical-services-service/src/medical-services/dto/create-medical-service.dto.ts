import { IsBoolean, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

// DTO: body of POST /medical-services.
export class CreateMedicalServiceDto {
  @IsString() @IsNotEmpty() @MaxLength(80)
  name: string;

  @IsString() @IsNotEmpty() @MaxLength(40)
  category: string;

  @IsNumber() @Min(0)
  price: number;

  @IsInt() @Min(5) @Max(480)
  durationMinutes: number;

  @IsOptional() @IsString() @MaxLength(500)
  description?: string;

  @IsOptional() @IsString()
  imageUrl?: string;

  @IsOptional() @IsBoolean()
  active?: boolean;
}
