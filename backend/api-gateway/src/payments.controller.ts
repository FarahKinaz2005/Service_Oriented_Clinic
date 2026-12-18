import { All, Controller, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { GatewayService } from './gateway.service.js';

// M3 routes: /payments -> payments-service, /invoices -> invoices-service (forwarded as-is, with the Authorization header).
// NOT exposed here on purpose:
//   - /webhooks/provider: the payment provider calls payments-service directly, because its signature is
//     computed on the exact body bytes and this gateway re-serialises the JSON body.
@Controller()
export class PaymentsController {
  constructor(private readonly gateway: GatewayService) {}

  // The pay call waits for the provider's webhook round trip, so it gets more time than the default 8 s.
  @All(['payments', 'payments/*path'])
  payments(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.gateway.forward('payments', req, res, 25000);
  }

  @All(['invoices', 'invoices/*path'])
  invoices(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.gateway.forward('invoices', req, res);
  }
}
