import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Payment } from '../payments/payment.types.js';
import { baseUrl, callService } from './http.js';

type Invoice = { id: number; number: string; status: 'paid' | 'refunded' };

// INSIDE M3: payments-service -> invoices-service (X-Internal-Secret).
//   POST  /invoices              after a successful payment (idempotent per paymentId)
//   PATCH /invoices/:id/status   { "status": "refunded" } after a refund
@Injectable()
export class InvoicesClient {
  constructor(private readonly config: ConfigService) {}

  private get url() {
    return baseUrl(this.config.get<string>('INVOICES_SERVICE_URL'), 'INVOICES_SERVICE_URL');
  }

  private get headers() {
    return { 'X-Internal-Secret': this.config.get<string>('INTERNAL_SECRET') ?? '' };
  }

  create(p: Payment) {
    return callService<Invoice>('invoices-service', `${this.url}/invoices`, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({
        paymentId: p.paymentId, appointmentId: p.appointmentId, patientId: p.patientId, patientName: p.patientName,
        doctorName: p.doctorName, serviceName: p.serviceName, appointmentDate: p.appointmentDate,
        appointmentStart: p.appointmentStart, amount: p.amount, ...(p.cardLast4 ? { cardLast4: p.cardLast4 } : {}),
      }),
    });
  }

  markRefunded(invoiceId: number) {
    return callService<Invoice>('invoices-service', `${this.url}/invoices/${invoiceId}/status`, {
      method: 'PATCH',
      headers: this.headers,
      body: JSON.stringify({ status: 'refunded' }),
    });
  }
}
