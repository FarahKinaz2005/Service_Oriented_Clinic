import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { baseUrl, callService } from './http.js';

export type OffersResponse = {
  offers: boolean;
  doctor: {
    id: number; name: string; specialty: string;
    availableDays: string[]; workingHours: { start: string; end: string }; status: string;
  };
  service: { id: number; name: string; price: number; durationMinutes: number; category: string; active?: boolean } | null;
};

// INTEGRATION with M1 (Catalog): "does doctor X offer service Y?" + price and duration.
@Injectable()
export class CatalogClient {
  constructor(private readonly config: ConfigService) {}

  offers(doctorId: number, serviceId: number) {
    const base = baseUrl(this.config.get('DOCTORS_SERVICE_URL'), 'DOCTORS_SERVICE_URL');
    return callService<OffersResponse>('doctors-service', `${base}/doctors/${doctorId}/offers/${serviceId}`);
  }
}
