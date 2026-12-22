import { All, Controller, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { GatewayService } from './gateway.service.js';

// M6 routes
@Controller()
export class PharmacyController {
  constructor(private readonly gateway: GatewayService) {}

  @All(['products', 'products/*path'])
  products(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.gateway.forward('products', req, res);
  }

  @All(['orders', 'orders/*path'])
  orders(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.gateway.forward('orders', req, res);
  }
}
