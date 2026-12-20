import { IsEmail, IsString, Length, MaxLength } from 'class-validator';

// DTO: public sign-up. Always creates a PATIENT (a role can never be chosen here).
export class RegisterDto {
  @IsString() @Length(2, 80)
  name: string;

  @IsEmail() @MaxLength(120)
  email: string;

  @IsString() @Length(8, 72)
  password: string;
}
