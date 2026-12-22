import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';

export type JwtUser = {
  sub: number; email?: string; name?: string;
  role: 'patient' | 'doctor' | 'admin' | 'service';
  doctorId?: number;
};

// GUARD 1: accepts either
//   - "Authorization: Bearer <token>" from a person (token issued by the Auth Service, shared JWT_SECRET), or
//   - "X-Internal-Secret: <INTERNAL_SECRET>" from another microservice (here: payments-service creating invoices).
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly config: ConfigService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: JwtUser }>();

    const internal = req.headers['x-internal-secret'];
    const secret = this.config.get<string>('INTERNAL_SECRET');
    if (internal) {
      if (secret && typeof internal === 'string' && internal.length === secret.length &&
        timingSafeEqual(Buffer.from(internal), Buffer.from(secret))) {
        req.user = { sub: 0, name: 'internal service', role: 'service' };
        return true;
      }
      throw new UnauthorizedException('Invalid internal secret');
    }

    const [type, token] = (req.headers.authorization ?? '').split(' ');
    if (type !== 'Bearer' || !token) throw new UnauthorizedException('Missing Bearer token');
    try {
      req.user = await this.jwt.verifyAsync<JwtUser>(token);
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
