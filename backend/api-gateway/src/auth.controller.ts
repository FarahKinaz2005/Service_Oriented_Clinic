import { All, Controller, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { GatewayService } from './gateway.service.js';

// Auth routes: /auth/register, /auth/login, /auth/me, /auth/users are forwarded as-is
// (body and Authorization header included) to the Auth Service.
@Controller()
export class AuthController {
  constructor(private readonly gateway: GatewayService) {}

  @All(['auth', 'auth/*path'])
  auth(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.gateway.forward('auth', req, res);
  }
}
