import { All, Controller, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { GatewayService } from './gateway.service.js';

// M1 routes: everything under /doctors and /medical-services is forwarded as-is.
@Controller()
export class CatalogController {
  constructor(private readonly gateway: GatewayService) {}

  @All(['doctors', 'doctors/*path'])
  doctors(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.gateway.forward('doctors', req, res);
  }

  @All(['medical-services', 'medical-services/*path'])
  medicalServices(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.gateway.forward('medical-services', req, res);
  }
}
