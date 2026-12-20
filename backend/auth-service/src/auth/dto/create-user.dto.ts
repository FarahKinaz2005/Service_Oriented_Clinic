import { IsEmail, IsIn, IsInt, IsString, Length, MaxLength, Min, ValidateIf } from 'class-validator';

// DTO: admin creates a doctor or admin account (doctor accounts must say which doctorId from M1 they are).
export class CreateUserDto {
  @IsString() @Length(2, 80)
  name: string;

  @IsEmail() @MaxLength(120)
  email: string;

  @IsString() @Length(8, 72)
  password: string;

  @IsIn(['patient', 'doctor', 'admin'])
  role: 'patient' | 'doctor' | 'admin';

  @ValidateIf(o => o.role === 'doctor') @IsInt() @Min(1)
  doctorId?: number;
}
