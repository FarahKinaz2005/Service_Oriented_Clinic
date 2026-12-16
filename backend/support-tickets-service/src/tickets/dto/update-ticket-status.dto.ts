import { IsIn } from 'class-validator';
import { TICKET_STATUSES, type TicketStatus } from '../ticket.types.js';

// DTO: body of PATCH /tickets/:id/status.
export class UpdateTicketStatusDto {
  @IsIn(TICKET_STATUSES)
  status: TicketStatus;
}
