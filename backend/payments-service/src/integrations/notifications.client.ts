import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Payment } from '../payments/payment.types.js';

// INTEGRATION with M4 (Notifications): the payment receipt, same event format M2 uses.
//   POST {NOTIFICATIONS_SERVICE_URL}/events   header X-Internal-Secret
//   { "type": "payment.succeeded" | "payment.refunded", "occurredAt": "...", "source": "payments-service", "data": {...} }
// Fire-and-forget: if M4 is down (or not set yet) the payment still succeeds; the event is only logged.
@Injectable()
export class NotificationsClient {
  private readonly logger = new Logger('NotificationsClient');

  constructor(private readonly config: ConfigService) {}

  publish(type: 'payment.succeeded' | 'payment.refunded', p: Payment) {
    const event = {
      type,
      occurredAt: new Date().toISOString(),
      source: 'payments-service',
      data: {
        paymentId: p.paymentId, appointmentId: p.appointmentId, patientId: p.patientId, patientName: p.patientName,
        doctorName: p.doctorName, serviceName: p.serviceName, date: p.appointmentDate, start: p.appointmentStart,
        amount: p.amount, currency: p.currency, invoiceNumber: p.invoiceNumber, status: p.status,
      },
    };

    const base = this.config.get<string>('NOTIFICATIONS_SERVICE_URL')?.trim().replace(/\/$/, '');
    if (!base) {
      this.logger.log(`[event not sent, NOTIFICATIONS_SERVICE_URL empty] ${type} ${p.paymentId}`);
      return;
    }
    void fetch(`${base}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Secret': this.config.get<string>('INTERNAL_SECRET') ?? '' },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(5000),
    })
      .then(res => this.logger.log(`${type} ${p.paymentId} -> M4 ${res.status}`))
      .catch(err => this.logger.warn(`${type} ${p.paymentId} -> M4 failed: ${(err as Error).message}`));
  }
}
