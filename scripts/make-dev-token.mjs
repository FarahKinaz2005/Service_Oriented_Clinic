// Makes a test JWT until the team's Auth Service is ready.
// Usage:  node scripts/make-dev-token.mjs admin
//         node scripts/make-dev-token.mjs doctor 1      (doctor whose doctorId = 1)
//         node scripts/make-dev-token.mjs patient 7     (patient whose user id "sub" = 7, default 999)
// Uses JWT_SECRET from the environment, or the same default the services use.
import { createHmac } from 'node:crypto';

const role = process.argv[2] ?? 'admin';
const extra = process.argv[3] ? Number(process.argv[3]) : undefined;
const doctorId = role === 'doctor' ? extra : undefined;
const sub = role === 'patient' && extra ? extra : 999;
const secret = process.env.JWT_SECRET ?? 'change-me-shared-team-secret';

const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const header = b64({ alg: 'HS256', typ: 'JWT' });
const payload = b64({ sub, name: role === 'patient' && extra ? `Dev patient ${extra}` : `Dev ${role}`, role, ...(doctorId ? { doctorId } : {}), iat: now, exp: now + 60 * 60 * 24 });
const signature = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');

console.log(`${header}.${payload}.${signature}`);
