import { IsIn, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';

// Body M3 (payments-service) sends after Stripe confirms (or fails) a payment.
export class PaymentWebhookDto {
  @IsInt() @Min(1)
  appointmentId: number;

  @IsString()
  paymentId: string;

  @IsIn(['paid', 'failed', 'refunded'])
  status: 'paid' | 'failed' | 'refunded';

  @IsOptional() @IsNumber()
  amount?: number;
}
