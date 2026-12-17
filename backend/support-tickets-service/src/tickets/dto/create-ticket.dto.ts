import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { TICKET_CATEGORIES } from '../ticket.types.js';

// DTO: body of POST /tickets. The first message is required.
export class CreateTicketDto {
  @IsString() @IsNotEmpty() @MaxLength(120)
  subject: string;

  @IsIn(TICKET_CATEGORIES)
  category: string;

  @IsString() @IsNotEmpty() @MaxLength(2000)
  message: string;
}
