import { IsOptional, IsString, MaxLength } from 'class-validator';

// DTO: POST /payments/:id/refund  { "reason": "Doctor unavailable" }  (admin)
export class RefundDto {
  @IsOptional() @IsString() @MaxLength(200)
  reason?: string;
}
