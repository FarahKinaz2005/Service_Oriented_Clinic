import { All, Controller, Get, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { GatewayService } from './gateway.service.js';

// M5 routes: /tickets and /faq -> support-tickets-service, /quiz -> health-quiz-service.
@Controller()
export class SupportQuizController {
  constructor(private readonly gateway: GatewayService) {}

  // Long polling: the service may hold this request for up to 25 s, so the gateway waits 30 s.
  // Declared before the catch-all below so it wins.
  @Get('tickets/:id/wait')
  waitForTicket(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.gateway.forward('support-tickets', req, res, 30000);
  }

  @All(['tickets', 'tickets/*path'])
  tickets(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.gateway.forward('support-tickets', req, res);
  }

  @All(['faq', 'faq/*path'])
  faq(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.gateway.forward('support-tickets', req, res);
  }

  @All(['quiz', 'quiz/*path'])
  quiz(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.gateway.forward('health-quiz', req, res);
  }
}
