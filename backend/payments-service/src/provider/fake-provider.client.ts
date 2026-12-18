import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes } from 'node:crypto';
import type { Payment, ProviderEventType } from '../payments/payment.types.js';

// FAKE PAYMENT PROVIDER (same idea as fake-payment.mjs in Lab 7): it plays THEIR server.
// A real provider charges the card on its own servers and later POSTs a signed event to the URL we registered.
// Here it decides the result from the test card number, signs the event with WEBHOOK_SECRET and
// POSTs it to PAYMENT_WEBHOOK_URL, exactly like an outside server would.
//   4000 0000 0000 0002 -> declined, any other valid number -> succeeded.
export const DECLINED_TEST_CARD = '4000000000000002';

@Injectable()
export class FakeProviderClient {
  private readonly logger = new Logger('FakePaymentProvider');

  constructor(private readonly config: ConfigService) {}

  async charge(payment: Payment, cardNumber: string): Promise<{ webhookStatus: number }> {
    const declined = cardNumber === DECLINED_TEST_CARD;
    const type: ProviderEventType = declined ? 'payment.failed' : 'payment.succeeded';
    const event = {
      eventId: `evt_${Date.now()}${randomBytes(4).toString('hex')}`,
      type,
      paymentId: payment.paymentId,
      amount: payment.amount,
      currency: payment.currency,
      cardLast4: cardNumber.slice(-4),
      ...(declined ? { failureReason: 'Card declined' } : {}),
      occurredAt: new Date().toISOString(),
    };

    const body = JSON.stringify(event);
    const signature = createHmac('sha256', this.config.get<string>('WEBHOOK_SECRET') || '').update(body).digest('hex');
    const url = this.config.get<string>('PAYMENT_WEBHOOK_URL') || 'http://localhost:4301/webhooks/provider';

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-signature': signature },
        body,
        signal: AbortSignal.timeout(20000),
      });
      this.logger.log(`${type} for ${payment.paymentId} -> ${url} answered ${res.status}`);
      return { webhookStatus: res.status };
    } catch (err) {
      this.logger.error(`could not deliver ${type} to ${url}: ${(err as Error).message}`);
      throw new BadGatewayException('The payment provider could not reach our webhook URL (check PAYMENT_WEBHOOK_URL)');
    }
  }
}
