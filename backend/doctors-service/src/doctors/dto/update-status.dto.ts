import { IsIn } from 'class-validator';
import { DOCTOR_STATUSES, type DoctorStatus } from '../doctor.types.js';

// DTO: body of PATCH /doctors/:id/status. This is what changes the live board.
export class UpdateStatusDto {
  @IsIn(DOCTOR_STATUSES)
  status: DoctorStatus;
}
