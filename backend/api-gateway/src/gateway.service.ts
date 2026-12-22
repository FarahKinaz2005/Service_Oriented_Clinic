import {
  BadGatewayException, HttpException, Injectable, InternalServerErrorException, ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response as ExpressResponse } from 'express';

// Only predefined destinations can be reached through the gateway.
const SERVICES = {
  // Auth (login / signup, issues the JWT every other service verifies)
  auth: 'AUTH_SERVICE_URL',
  // M1 Catalog
  doctors: 'DOCTORS_SERVICE_URL',
  'medical-services': 'MEDICAL_SERVICES_URL',
  // M2 Booking
  appointments: 'APPOINTMENTS_SERVICE_URL',
  slots: 'SLOTS_SERVICE_URL',
  // M5
  'support-tickets': 'SUPPORT_SERVICE_URL',
  'health-quiz': 'QUIZ_SERVICE_URL',
  // M3 Payments
  payments: 'PAYMENTS_SERVICE_URL',
  invoices: 'INVOICES_SERVICE_URL',
  //M6
  products: 'PRODUCTS_SERVICE_URL',
  orders: 'ORDERS_SERVICE_URL',
  // M4: add yours here, plus a controller like booking.controller.ts
} as const;
export type ServiceName = keyof typeof SERVICES;

@Injectable()
export class GatewayService {
  constructor(private readonly config: ConfigService) {}

  // Forwards method, path, query string, JSON body and the Authorization header.
  // timeoutMs: 8 s by default. M5's long-polling route passes 30 s, because the service holds it open up to 25 s.
  async forward(service: ServiceName, req: Request, res?: ExpressResponse, timeoutMs = 8000) {
    const baseUrl = this.config.get<string>(SERVICES[service]);
    if (!baseUrl) throw new InternalServerErrorException(`Missing ${SERVICES[service]}`);

    const url = `${baseUrl.replace(/\/$/, '')}${req.originalUrl}`;
    const hasBody = !['GET', 'HEAD', 'DELETE'].includes(req.method);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (req.headers.authorization) headers.Authorization = req.headers.authorization;

    let response: Response;
    try {
      response = await fetch(url, {
        method: req.method,
        headers,
        body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new ServiceUnavailableException(`${service} service is unavailable`);
    }

    let result: unknown;
    try {
      result = await response.json();
    } catch {
      throw new BadGatewayException(`${service} service returned an invalid response`);
    }
    if (!response.ok) throw new HttpException(result as object, response.status);
    res?.status(response.status); // keep the service's status code (e.g. 201 Created)
    return result;
  }

  // Used by GET /health: checks every service the gateway knows.
  async healthAll() {
    const out: Record<string, string> = { gateway: 'up' };
    await Promise.all(
      (Object.keys(SERVICES) as ServiceName[]).map(async name => {
        const baseUrl = this.config.get<string>(SERVICES[name]);
        try {
          const r = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(4000) });
          out[name] = r.ok ? 'up' : 'down';
        } catch {
          out[name] = 'down';
        }
      }),
    );
    return out;
  }
}
