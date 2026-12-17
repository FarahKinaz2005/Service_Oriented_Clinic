import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

// DTO: body of POST /tickets/:id/messages (a patient follow-up or an admin reply).
export class AddMessageDto {
  @IsString() @IsNotEmpty() @MaxLength(2000)
  text: string;
}
