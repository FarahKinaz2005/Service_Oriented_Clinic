import { IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

export class CreateAppointmentDto {
  @IsInt() @Min(1)
  doctorId: number;

  @IsInt() @Min(1)
  serviceId: number;

  // e.g. "1-20261215-1000" (from GET /slots or the WebSocket)
  @IsString() @Matches(/^\d+-\d{8}-\d{4}$/, { message: 'slotId must look like 1-20261215-1000' })
  slotId: string;

  @IsOptional() @IsString() @MaxLength(500)
  notes?: string;
}
