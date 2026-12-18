import { IsInt, IsNumber, IsOptional, IsString, Length, Matches, Min } from 'class-validator';

// DTO: body payments-service sends after a payment succeeds (service to service, X-Internal-Secret).
export class CreateInvoiceDto {
  @IsString() @Matches(/^pay_\d+$/)
  paymentId: string;

  @IsInt() @Min(1)
  appointmentId: number;

  @IsInt() @Min(0)
  patientId: number;

  @IsString()
  patientName: string;

  @IsString()
  doctorName: string;

  @IsString()
  serviceName: string;

  @IsString()
  appointmentDate: string;

  @IsString()
  appointmentStart: string;

  @IsNumber() @Min(0)
  amount: number;

  @IsOptional() @IsString() @Length(4, 4)
  cardLast4?: string;
}
