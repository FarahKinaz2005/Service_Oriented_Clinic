import { Body, Controller, HttpCode, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { LoggingInterceptor } from '../common/interceptors/logging.interceptor.js';
import { AppointmentsService } from '../appointments/appointments.service.js';
import { PaymentWebhookDto } from './dto/payment-webhook.dto.js';

// INTERNAL WEBHOOK from M3 (payments-service), called after Stripe's own webhook reaches M3.
//   POST /webhooks/payment   header X-Internal-Secret
//   { "appointmentId": 12, "paymentId": "pi_123", "status": "paid", "amount": 600 }
// Idempotent: M3 can safely retry the same call.
@Controller('webhooks')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(LoggingInterceptor)
export class WebhooksController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Post('payment')
  @HttpCode(200)
  @Roles('service')
  payment(@Body() dto: PaymentWebhookDto) {
    return this.appointments.applyPayment(dto);
  }
}
