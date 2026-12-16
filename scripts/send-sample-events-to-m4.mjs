// For M4 (notifications): sends the 3 events M2 really sends, to YOUR service, WITHOUT running M2, MongoDB or M1.
// Usage:  node scripts/send-sample-events-to-m4.mjs [http://localhost:4204]
// Your service must accept POST /events with header X-Internal-Secret. Dev secret matches the .env.example default.
const base = (process.argv[2] ?? process.env.NOTIFICATIONS_SERVICE_URL ?? 'http://localhost:4204').replace(/\/$/, '');
const secret = process.env.INTERNAL_SECRET ?? 'change-me-internal-secret';

const data = {
  appointmentId: 1, patientId: 5, patientName: 'Dev patient', doctorId: 1, doctorName: 'Dr. Mona Hassan',
  serviceId: 1, serviceName: 'General checkup', date: '2026-12-20', start: '10:00', startsAt: '2026-12-20T08:00:00.000Z',
  price: 600,
};
const events = [
  ['appointment.booked',    { ...data, status: 'pending_payment', paymentStatus: 'unpaid' }],
  ['appointment.confirmed', { ...data, status: 'confirmed',       paymentStatus: 'paid' }],
  ['appointment.cancelled', { ...data, status: 'cancelled',       paymentStatus: 'unpaid' }],
];

for (const [type, d] of events) {
  const body = { type, occurredAt: new Date().toISOString(), source: 'appointments-service', data: d };
  try {
    const res = await fetch(`${base}/events`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Internal-Secret': secret }, body: JSON.stringify(body) });
    console.log(type, '->', res.status);
  } catch (e) { console.log(type, '-> could not reach', base, '(is your service running?)'); }
}
