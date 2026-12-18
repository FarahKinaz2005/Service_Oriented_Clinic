import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';

// GUARD 3 (webhook): the payment provider is a server, not a user, so it has no JWT.
// It proves who it is with a signature (Lab 7, Part 5):
//   x-signature = HMAC-SHA256(raw request body, WEBHOOK_SECRET), as hex.
// We recompute it on the exact bytes we received (rawBody: true in main.ts) and compare in constant time.
@Injectable()
export class WebhookSignatureGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RawBodyRequest<Request>>();
    const secret = this.config.get<string>('WEBHOOK_SECRET') || '';
    const signature = req.headers['x-signature'];

    // Some hosts hand us an already-parsed body; JSON.stringify gives the same bytes the provider signed.
    const raw = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    const expected = createHmac('sha256', secret).update(raw).digest('hex');

    const ok = typeof signature === 'string' && signature.length === expected.length &&
      timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
    if (!secret || !ok) throw new UnauthorizedException('Invalid webhook signature');
    return true;
  }
}
