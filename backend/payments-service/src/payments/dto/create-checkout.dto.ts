import { IsInt, Min } from 'class-validator';

// DTO: POST /payments/checkout  { "appointmentId": 12 }
export class CreateCheckoutDto {
  @IsInt() @Min(1)
  appointmentId: number;
}
