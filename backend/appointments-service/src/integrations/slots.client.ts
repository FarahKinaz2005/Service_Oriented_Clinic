import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { baseUrl, callService } from './http.js';

export type SlotDto = {
  id: string; doctorId: number; date: string; start: string; end: string; startsAt: string;
  status: 'free' | 'locked' | 'booked'; lockedBy: number | null; appointmentId: number | null;
};

// INTEGRATION inside M2: appointments-service -> schedule-slots-service.
@Injectable()
export class SlotsClient {
  constructor(private readonly config: ConfigService) {}

  private get base() {
    return baseUrl(this.config.get('SLOTS_SERVICE_URL'), 'SLOTS_SERVICE_URL');
  }

  private get headers() {
    return { 'X-Internal-Secret': this.config.get<string>('INTERNAL_SECRET') ?? '' };
  }

  get(slotId: string) {
    return callService<SlotDto>('schedule-slots-service', `${this.base}/slots/${encodeURIComponent(slotId)}`);
  }

  // 409 if someone else holds or booked it.
  book(slotId: string, patientId: number, appointmentId: number) {
    return callService<SlotDto>('schedule-slots-service', `${this.base}/slots/${encodeURIComponent(slotId)}/book`, {
      method: 'POST', headers: this.headers, body: JSON.stringify({ patientId, appointmentId }),
    });
  }

  release(slotId: string, appointmentId: number) {
    return callService<SlotDto>('schedule-slots-service', `${this.base}/slots/${encodeURIComponent(slotId)}/release`, {
      method: 'POST', headers: this.headers, body: JSON.stringify({ appointmentId }),
    });
  }
}
