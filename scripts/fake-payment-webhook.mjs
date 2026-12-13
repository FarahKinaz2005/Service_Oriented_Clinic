// Pretends to be M3 (payments-service) until it is ready: tells appointments-service that a payment succeeded.
// Usage:  node scripts/fake-payment-webhook.mjs <appointmentId> [paid|failed|refunded]
// Uses APPOINTMENTS_SERVICE_URL and INTERNAL_SECRET from the environment, or the local defaults.
const id = Number(process.argv[2]);
const status = process.argv[3] ?? 'paid';
if (!id) { console.error('Usage: node scripts/fake-payment-webhook.mjs <appointmentId> [paid|failed|refunded]'); process.exit(1); }

const base = (process.env.APPOINTMENTS_SERVICE_URL ?? 'http://localhost:4201').replace(/\/$/, '');
const res = await fetch(`${base}/webhooks/payment`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Internal-Secret': process.env.INTERNAL_SECRET ?? 'change-me-internal-secret' },
  body: JSON.stringify({ appointmentId: id, paymentId: `pi_test_${Date.now()}`, status }),
});
console.log(res.status, JSON.stringify(await res.json(), null, 2));
