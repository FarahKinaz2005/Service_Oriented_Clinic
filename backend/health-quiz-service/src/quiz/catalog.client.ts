import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { RecommendedDoctor, RecommendedService } from './quiz.types.js';

// INTEGRATION with M1 (Catalog) over HTTP.
// health-quiz-service -> medical-services-service  GET /medical-services?category=Dental
// health-quiz-service -> doctors-service           GET /doctors?specialty=Dentistry
// Returns null when M1 cannot be reached, so the quiz still works and says so on the result page.
@Injectable()
export class CatalogClient {
  constructor(private readonly config: ConfigService) {}

  async servicesIn(category: string): Promise<RecommendedService[] | null> {
    const rows = await this.get<RecommendedService[]>('MEDICAL_SERVICES_URL', `/medical-services?category=${encodeURIComponent(category)}`);
    return rows?.map(s => ({ id: s.id, name: s.name, category: s.category, price: s.price, durationMinutes: s.durationMinutes })) ?? null;
  }

  async doctorsIn(specialty: string): Promise<RecommendedDoctor[] | null> {
    const rows = await this.get<RecommendedDoctor[]>('DOCTORS_SERVICE_URL', `/doctors?specialty=${encodeURIComponent(specialty)}`);
    return rows?.map(d => ({ id: d.id, name: d.name, specialty: d.specialty, status: d.status })) ?? null;
  }

  private async get<T>(envName: string, path: string): Promise<T | null> {
    const base = this.config.get<string>(envName);
    if (!base) {
      console.error(`[health-quiz-service] ${envName} is not set`);
      return null;
    }
    const url = `${base.trim().replace(/\/$/, '')}${path}`;
    try {
      // 10 s, same as M1: a Vercel cold start can take several seconds.
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) {
        console.error(`[health-quiz-service] GET ${url} returned ${res.status}`);
        return null;
      }
      return (await res.json()) as T;
    } catch (err) {
      const e = err as Error & { cause?: unknown };
      console.error(`[health-quiz-service] GET ${url} failed:`, e.name, e.message, e.cause);
      return null;
    }
  }
}
