import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Appointment } from '../payments/payment.types.js';
import { baseUrl, callService } from './http.js';

// INTEGRATION with M2 (Booking, appointments-service). Both calls use the X-Internal-Secret header.
//   GET  /appointments/:id      -> price and status at checkout
//   POST /webhooks/payment      -> M2's internal webhook: { appointmentId, paymentId, status, amount }
//        200 ok (safe to retry) · 404 unknown appointment · 409 appointment was cancelled -> we refund
@Injectable()
export class AppointmentsClient {
  constructor(private readonly config: ConfigService) {}

  private get url() {
    return baseUrl(this.config.get<string>('APPOINTMENTS_SERVICE_URL'), 'APPOINTMENTS_SERVICE_URL');
  }

  private get headers() {
    return { 'X-Internal-Secret': this.config.get<string>('INTERNAL_SECRET') ?? '' };
  }

  getAppointment(id: number) {
    return callService<Appointment>('appointments-service', `${this.url}/appointments/${id}`, { headers: this.headers });
  }

  reportPayment(body: { appointmentId: number; paymentId: string; status: 'paid' | 'failed' | 'refunded'; amount: number }) {
    return callService<{ received: boolean }>('appointments-service', `${this.url}/webhooks/payment`, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify(body),
    });
  }
}
