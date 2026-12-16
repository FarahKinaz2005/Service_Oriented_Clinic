// For M3 (payments): a fake appointments-service, so you can build and test checkout WITHOUT running M2, MongoDB or M1.
// Usage:  node scripts/mock-m2-for-m3.mjs            (listens on http://localhost:4201, the real M2 port)
// Then point APPOINTMENTS_SERVICE_URL at it. Dev secret below matches the .env.example default.
import { createServer } from 'node:http';

const SECRET = process.env.INTERNAL_SECRET ?? 'change-me-internal-secret';
const appointments = {
  1: { id: 1, patientId: 5, patientName: 'Dev patient', doctorId: 1, doctorName: 'Dr. Mona Hassan', serviceName: 'General checkup',
       price: 600, date: '2026-12-20', start: '10:00', status: 'pending_payment', paymentStatus: 'unpaid', paymentId: null },
  2: { id: 2, status: 'cancelled', paymentStatus: 'unpaid', price: 600 }, // use this one to see the 409 case
};

const send = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };

createServer(async (req, res) => {
  if (req.url === '/health') return send(res, 200, { service: 'mock-appointments-service', status: 'ok' });
  if (req.headers['x-internal-secret'] !== SECRET) return send(res, 401, { statusCode: 401, message: 'Invalid internal secret' });

  const m = req.url.match(/^\/appointments\/(\d+)$/);
  if (req.method === 'GET' && m) {
    const a = appointments[m[1]];
    return a ? send(res, 200, a) : send(res, 404, { statusCode: 404, message: 'Appointment not found' });
  }
  if (req.method === 'POST' && req.url === '/webhooks/payment') {
    let raw = ''; for await (const c of req) raw += c;
    const { appointmentId, paymentId, status } = JSON.parse(raw || '{}');
    const a = appointments[appointmentId];
    if (!a) return send(res, 404, { statusCode: 404, message: 'Appointment not found' });
    if (a.status === 'cancelled' && status === 'paid') return send(res, 409, { statusCode: 409, message: 'Appointment was cancelled, refund the payment' });
    if (status === 'paid') Object.assign(a, { status: 'confirmed', paymentStatus: 'paid', paymentId });
    if (status === 'refunded') Object.assign(a, { paymentStatus: 'refunded' });
    return send(res, 200, { received: true, appointment: a });
  }
  send(res, 404, { statusCode: 404, message: 'Not in the mock' });
}).listen(4201, () => console.log('mock appointments-service on http://localhost:4201  (appointment 1 = pending, 2 = cancelled)'));
