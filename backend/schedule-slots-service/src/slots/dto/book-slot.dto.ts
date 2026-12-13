import { IsInt, Min } from 'class-validator';

// Sent by appointments-service (internal) when it books a slot.
export class BookSlotDto {
  @IsInt() @Min(1)
  patientId: number;

  @IsInt() @Min(1)
  appointmentId: number;
}
