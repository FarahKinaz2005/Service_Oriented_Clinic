// M3 (payments): plays the PAYMENT PROVIDER's server from the terminal, like fake-payment.mjs in Lab 7.
// It signs the event with WEBHOOK_SECRET and POSTs it to payments-service's webhook.
// Usage:  node scripts/fake-payment-provider.mjs <paymentNumber> <amount> [--fail] [--wrong-secret] [--twice]
//   node scripts/fake-payment-provider.mjs 1 600                 -> 200, payment pay_1 succeeds (M2 confirms, invoice created)
//   node scripts/fake-payment-provider.mjs 1 600 --fail          -> 200, payment pay_1 failed
//   node scripts/fake-payment-provider.mjs 1 600 --wrong-secret  -> 401 Invalid webhook signature
//   node scripts/fake-payment-provider.mjs 1 600 --twice         -> sends the SAME event twice: the 2nd is "duplicate"
// Uses PAYMENT_WEBHOOK_URL and WEBHOOK_SECRET from the environment, or the local defaults.
import { createHmac, randomBytes } from 'node:crypto';

const args = process.argv.slice(2);
const [number, amount] = args.filter(a => !a.startsWith('--'));
if (!number || !amount) {
  console.error('Usage: node scripts/fake-payment-provider.mjs <paymentNumber> <amount> [--fail] [--wrong-secret] [--twice]');
  process.exit(1);
}

const url = process.env.PAYMENT_WEBHOOK_URL ?? 'http://localhost:4301/webhooks/provider';
const secret = args.includes('--wrong-secret') ? 'not-the-real-secret' : (process.env.WEBHOOK_SECRET ?? 'clinic-webhook-secret');
const fail = args.includes('--fail');

const body = JSON.stringify({
  eventId: `evt_${Date.now()}${randomBytes(4).toString('hex')}`,
  type: fail ? 'payment.failed' : 'payment.succeeded',
  paymentId: `pay_${number}`,
  amount: Number(amount),
  currency: 'EGP',
  cardLast4: fail ? '0002' : '4242',
  ...(fail ? { failureReason: 'Card declined' } : {}),
  occurredAt: new Date().toISOString(),
});
const signature = createHmac('sha256', secret).update(body).digest('hex');

for (let i = 0; i < (args.includes('--twice') ? 2 : 1); i++) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-signature': signature }, body });
  console.log(`Webhook ${fail ? 'payment.failed' : 'payment.succeeded'} for pay_${number}: HTTP ${res.status}`, await res.text());
}
