import { All, Controller, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { GatewayService } from './gateway.service.js';

// M2 routes: everything under /appointments and /slots is forwarded as-is (with the Authorization header).
// NOT exposed here on purpose:
//   - /webhooks/payment: M3 calls appointments-service directly with X-Internal-Secret (service to service).
//   - the WebSocket (/slots namespace): the browser connects straight to schedule-slots-service,
//     because this gateway forwards plain HTTP only (NEXT_PUBLIC_SLOTS_WS_URL in the frontend).
@Controller()
export class BookingController {
  constructor(private readonly gateway: GatewayService) {}

  @All(['appointments', 'appointments/*path'])
  appointments(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.gateway.forward('appointments', req, res);
  }

  @All(['slots', 'slots/*path'])
  slots(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.gateway.forward('slots', req, res);
  }
}
