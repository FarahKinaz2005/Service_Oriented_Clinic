import { IsInt, Min } from 'class-validator';

// Sent by appointments-service (internal) when an appointment is cancelled.
export class ReleaseSlotDto {
  @IsInt() @Min(1)
  appointmentId: number;
}
