import { IsIn, IsISO8601, IsNumber, IsOptional, IsString, Length, Matches, Min } from 'class-validator';
import type { ProviderEventType } from '../../payments/payment.types.js';

// DTO: the body the payment provider POSTs to /webhooks/provider (signed with x-signature).
export class ProviderEventDto {
  @IsString() @Matches(/^evt_[A-Za-z0-9]+$/)
  eventId: string;

  @IsIn(['payment.succeeded', 'payment.failed'])
  type: ProviderEventType;

  @IsString() @Matches(/^pay_\d+$/)
  paymentId: string;

  @IsNumber() @Min(0)
  amount: number;

  @IsIn(['EGP'])
  currency: 'EGP';

  @IsOptional() @IsString() @Length(4, 4)
  cardLast4?: string;

  @IsOptional() @IsString()
  failureReason?: string;

  @IsISO8601()
  occurredAt: string;
}
