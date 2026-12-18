import {
  Body, Controller, Get, HttpCode, Param, ParseEnumPipe, Post, Query, Req, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator.js';
import { JwtAuthGuard, type JwtUser } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { LoggingInterceptor } from '../common/interceptors/logging.interceptor.js';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe.js';
import { CreateCheckoutDto } from './dto/create-checkout.dto.js';
import { PayDto } from './dto/pay.dto.js';
import { RefundDto } from './dto/refund.dto.js';
import { PaymentsService } from './payments.service.js';

enum PaymentStatusFilter { pending = 'pending', paid = 'paid', failed = 'failed', refunded = 'refunded' }

// CONTROLLER: routes only, logic in PaymentsService.
// Every route needs a user token (Bearer JWT) or, for service-to-service calls, the X-Internal-Secret header.
@Controller('payments')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(LoggingInterceptor)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  // Step 1 of /checkout/[appointmentId]: reads the price from M2 and creates (or reuses) the payment.
  @Post('checkout')
  @Roles('patient')
  checkout(@Body() dto: CreateCheckoutDto, @Req() req: { user: JwtUser }) {
    return this.payments.checkout(dto, req.user);
  }

  // Step 2: send the card to the provider. The result arrives through the webhook.
  @Post(':id/pay')
  @HttpCode(200)
  @Roles('patient')
  pay(@Param('id', ParseIdPipe) id: number, @Body() dto: PayDto, @Req() req: { user: JwtUser }) {
    return this.payments.pay(id, dto, req.user);
  }

  @Post(':id/refund')
  @HttpCode(200)
  @Roles('admin')
  refund(@Param('id', ParseIdPipe) id: number, @Body() dto: RefundDto) {
    return this.payments.refund(id, dto.reason);
  }

  // Retry the invoice if invoices-service was down when the payment succeeded.
  @Post(':id/invoice')
  @HttpCode(200)
  @Roles('admin')
  invoice(@Param('id', ParseIdPipe) id: number) {
    return this.payments.createInvoice(id);
  }

  // GET /payments?status=paid  (patient: own payments, admin: all)
  @Get()
  @Roles('patient', 'admin')
  list(
    @Req() req: { user: JwtUser },
    @Query('status', new ParseEnumPipe(PaymentStatusFilter, { optional: true })) status?: PaymentStatusFilter,
  ) {
    return this.payments.list(req.user, status);
  }

  @Get('appointment/:appointmentId')
  @Roles('patient', 'admin', 'service')
  byAppointment(@Param('appointmentId', ParseIdPipe) appointmentId: number, @Req() req: { user: JwtUser }) {
    return this.payments.findByAppointment(appointmentId, req.user);
  }

  @Get(':id')
  @Roles('patient', 'admin', 'service')
  findOne(@Param('id', ParseIdPipe) id: number, @Req() req: { user: JwtUser }) {
    return this.payments.findOne(id, req.user);
  }

  // The webhook events received for this payment (to show the real-time flow during the discussion).
  @Get(':id/events')
  @Roles('patient', 'admin')
  events(@Param('id', ParseIdPipe) id: number, @Req() req: { user: JwtUser }) {
    return this.payments.webhookEvents(id, req.user);
  }
}
