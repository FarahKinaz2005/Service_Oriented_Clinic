import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Appointment, AppointmentEventType } from '../appointments/appointment.types.js';

// INTEGRATION with M4 (Notifications): M2 tells M4 when something happens to an appointment.
//   POST {NOTIFICATIONS_SERVICE_URL}/events   header X-Internal-Secret
//   { "type": "appointment.booked", "occurredAt": "...", "data": { appointmentId, patientId, ... } }
// Fire-and-forget: if M4 is down the booking still succeeds (the failure is logged).
@Injectable()
export class EventsClient {
  private readonly logger = new Logger('EventsClient');

  constructor(private readonly config: ConfigService) {}

  publish(type: AppointmentEventType, a: Appointment, extra: Record<string, unknown> = {}) {
    const event = {
      type,
      occurredAt: new Date().toISOString(),
      source: 'appointments-service',
      data: {
        appointmentId: a.id, patientId: a.patientId, patientName: a.patientName,
        doctorId: a.doctorId, doctorName: a.doctorName, serviceId: a.serviceId, serviceName: a.serviceName,
        date: a.date, start: a.start, startsAt: a.startsAt, price: a.price,
        status: a.status, paymentStatus: a.paymentStatus, ...extra,
      },
    };

    const base = this.config.get<string>('NOTIFICATIONS_SERVICE_URL')?.trim().replace(/\/$/, '');
    if (!base) {
      this.logger.log(`[event not sent, NOTIFICATIONS_SERVICE_URL empty] ${type} #${a.id}`);
      return;
    }
    void fetch(`${base}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Secret': this.config.get<string>('INTERNAL_SECRET') ?? '' },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(5000),
    })
      .then(res => this.logger.log(`${type} #${a.id} -> M4 ${res.status}`))
      .catch(err => this.logger.warn(`${type} #${a.id} -> M4 failed: ${(err as Error).message}`));
  }
}
