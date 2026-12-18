import { Body, Controller, HttpCode, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { WebhookSignatureGuard } from '../common/guards/webhook-signature.guard.js';
import { LoggingInterceptor } from '../common/interceptors/logging.interceptor.js';
import { PaymentsService } from '../payments/payments.service.js';
import { ProviderEventDto } from './dto/provider-event.dto.js';

// REAL-TIME FEATURE: WEBHOOK ("do not call us, we will call you", Lab 7 Part 5).
// The payment provider's SERVER calls this route the moment a payment succeeds or fails.
//   POST /webhooks/provider   header x-signature: <hex HMAC-SHA256 of the raw body>
//   { "eventId": "evt_...", "type": "payment.succeeded", "paymentId": "pay_3", "amount": 600, ... }
// 1) the guard verifies the signature (401 if wrong)   2) the DTO validates the body (400 if wrong)
// 3) the service updates the payment, then calls M2's webhook and invoices-service   4) we answer 200.
// NOT exposed on the API Gateway: the provider calls this service directly (the gateway re-serialises bodies).
@Controller('webhooks')
@UseInterceptors(LoggingInterceptor)
export class WebhooksController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('provider')
  @HttpCode(200) // 200 tells the provider "received"; anything else means "try again later"
  @UseGuards(WebhookSignatureGuard)
  provider(@Body() event: ProviderEventDto) {
    return this.payments.handleProviderEvent(event);
  }
}
