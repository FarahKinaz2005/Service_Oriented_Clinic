import { IsString, Length, Matches } from 'class-validator';

// DTO: POST /payments/:id/pay  (the card form on /checkout/[appointmentId]).
// Test cards: 4242 4242 4242 4242 succeeds, 4000 0000 0000 0002 is declined.
export class PayDto {
  @IsString() @Length(2, 60)
  cardHolder: string;

  @IsString() @Matches(/^\d{13,19}$/, { message: 'cardNumber must be 13 to 19 digits' })
  cardNumber: string;

  @IsString() @Matches(/^(0[1-9]|1[0-2])\/\d{2}$/, { message: 'expiry must be MM/YY' })
  expiry: string;

  @IsString() @Matches(/^\d{3,4}$/, { message: 'cvc must be 3 or 4 digits' })
  cvc: string;
}
