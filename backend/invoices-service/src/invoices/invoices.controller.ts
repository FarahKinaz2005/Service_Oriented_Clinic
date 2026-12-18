import {
  Body, Controller, Get, HttpCode, Param, ParseEnumPipe, Patch, Post, Query, Req, Res, UseGuards, UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { Roles } from '../common/decorators/roles.decorator.js';
import { JwtAuthGuard, type JwtUser } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { LoggingInterceptor } from '../common/interceptors/logging.interceptor.js';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe.js';
import { CreateInvoiceDto } from './dto/create-invoice.dto.js';
import { UpdateInvoiceStatusDto } from './dto/update-invoice-status.dto.js';
import { InvoicesService } from './invoices.service.js';

enum InvoiceStatusFilter { paid = 'paid', refunded = 'refunded' }

// CONTROLLER: routes only, logic in InvoicesService.
// Every route needs a user token (Bearer JWT) or, for service-to-service calls, the X-Internal-Secret header.
@Controller('invoices')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(LoggingInterceptor)
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  // Internal: payments-service creates the invoice after the payment webhook says "succeeded".
  // 201 the first time, 200 if this payment already has an invoice (safe to retry).
  @Post()
  @Roles('service')
  async create(@Body() dto: CreateInvoiceDto, @Res({ passthrough: true }) res: Response) {
    const { created, invoice } = await this.invoices.create(dto);
    res.status(created ? 201 : 200);
    return invoice;
  }

  // GET /invoices?status=paid|refunded  (patient: own invoices, admin: all)
  @Get()
  @Roles('patient', 'admin')
  list(
    @Req() req: { user: JwtUser },
    @Query('status', new ParseEnumPipe(InvoiceStatusFilter, { optional: true })) status?: InvoiceStatusFilter,
  ) {
    return this.invoices.list(req.user, status);
  }

  @Get('payment/:paymentId')
  @Roles('service', 'admin')
  byPayment(@Param('paymentId') paymentId: string) {
    return this.invoices.findByPayment(paymentId);
  }

  @Get(':id')
  @Roles('patient', 'admin')
  findOne(@Param('id', ParseIdPipe) id: number, @Req() req: { user: JwtUser }) {
    return this.invoices.findOne(id, req.user);
  }

  // Internal: payments-service marks the invoice refunded after a refund.
  @Patch(':id/status')
  @HttpCode(200)
  @Roles('service', 'admin')
  updateStatus(@Param('id', ParseIdPipe) id: number, @Body() dto: UpdateInvoiceStatusDto) {
    return this.invoices.updateStatus(id, dto.status);
  }
}
