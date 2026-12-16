# CS425 Team Project — M2 Documentation (Booking)

**Student:** Retag · **ID:** 248727
**Project:** CS425 Clinic · **GitHub:** https://github.com/FarahKinaz2005/Service_Oriented_Clinic

---

## 1. Overview of my microservices

| Service | Database | Purpose |
|---|---|---|
| **appointments-service** | `appointments_db` | Patients' appointments: create (book), list, cancel. Keeps the status (`pending_payment` → `confirmed` / `cancelled`) and the payment state that M3 reports through a webhook. |
| **schedule-slots-service** | `slots_db` | The doctors' time slots (30 min each), generated from the doctor's working days and hours in M1. Runs the **WebSocket** that locks a slot live while a patient is booking it. |

appointments-service never writes to `slots_db`. It asks schedule-slots-service over HTTP to book or release a slot.

## 2. Architecture diagram

```mermaid
flowchart TB
  B[Browser - Next.js] -->|HTTPS| G[API Gateway]
  B <-->|WebSocket socket.io /slots| SL[schedule-slots-service]
  G -->|/appointments/*| AP[appointments-service]
  G -->|/slots/*| SL
  G -->|/doctors/* /medical-services/*| M1[M1 doctors + medical-services]
  AP -->|GET /doctors/:id/offers/:serviceId| M1
  AP -->|GET /slots/:id, POST /slots/:id/book, /release| SL
  SL -->|GET /doctors/:id  working days + hours| M1
  M3[M3 payments-service] -->|POST /webhooks/payment  X-Internal-Secret| AP
  AP -->|POST /events  appointment.booked / confirmed / cancelled| M4[M4 notifications-service]
  M4 -->|GET /appointments/upcoming  reminders| AP
  AP --- ADB[(appointments_db)]
  SL --- SDB[(slots_db)]
```

## 3. API endpoints

The browser calls them through the gateway (same paths). Service-to-service calls use the header `X-Internal-Secret`.

### appointments-service (port 4201)

| Method | Path | Auth | Purpose | Request example | Response example |
|---|---|---|---|---|---|
| POST | `/appointments` | patient | Book a slot | `{"doctorId":1,"serviceId":1,"slotId":"1-20261214-1000","notes":"first visit"}` | `201 {"id":2,"status":"pending_payment","price":600,"doctorName":"Dr. Mona Hassan","date":"2026-12-14","start":"10:00",...}` |
| GET | `/appointments?status=&date=` | patient / doctor / admin | Patient: own; doctor: own patients; admin: all | – | `[{"id":2,"status":"confirmed",...}]` |
| GET | `/appointments/:id` | owner, the doctor, admin, internal | One appointment (M3's checkout uses it for the price) | – | `{"id":2,"price":600,...}` |
| PATCH | `/appointments/:id/cancel` | patient (own) / admin | Cancel, frees the slot | `{"reason":"busy"}` | `{"id":2,"status":"cancelled",...}` |
| GET | `/appointments/upcoming?hours=24` | internal / admin | Confirmed appointments in the next N hours (for M4 reminders) | – | `[{"id":2,"startsAt":"2026-12-14T08:00:00.000Z",...}]` |
| POST | `/webhooks/payment` | internal (M3) | Payment result; idempotent | `{"appointmentId":2,"paymentId":"pi_1","status":"paid","amount":600}` | `{"received":true,"appointment":{"status":"confirmed","paymentStatus":"paid",...}}` |
| GET | `/health` | – | Health check | – | `{"service":"appointments-service","status":"ok"}` |

### schedule-slots-service (port 4202)

| Method | Path | Auth | Purpose | Request example | Response example |
|---|---|---|---|---|---|
| GET | `/slots?doctorId=1&date=2026-12-14` | – | Slots of one day (generated on first request) | – | `[{"id":"1-20261214-1000","start":"10:00","end":"10:30","status":"free",...}]` |
| GET | `/slots/schedule/:doctorId?days=7` | – | Free/booked count per day (ISR page) | – | `{"doctorName":"Dr. Mona Hassan","days":[{"date":"2026-12-14","day":"Mon","working":true,"total":12,"free":11,"booked":1}]}` |
| GET | `/slots/:id` | – | One slot | – | `{"id":"1-20261214-1000","status":"locked","lockedBy":5,...}` |
| POST | `/slots/:id/book` | internal | Book (only if free or locked by this patient) | `{"patientId":5,"appointmentId":2}` | slot with `status:"booked"`, or `409` |
| POST | `/slots/:id/release` | internal | Free the slot after a cancel | `{"appointmentId":2}` | slot with `status:"free"` |
| GET | `/health` | – | Health check | – | `{"service":"schedule-slots-service","status":"ok"}` |

**WebSocket** (socket.io, namespace `/slots`, same port). Token in the handshake: `io(url + '/slots', { auth: { token } })`.

| Direction | Event | Payload | Reply (ack) |
|---|---|---|---|
| client → server | `join` | `{ doctorId, date }` | `{ ok, slots }` |
| client → server | `lock` | `{ slotId }` | `{ ok, slot }` or `{ ok:false, error }` |
| client → server | `unlock` | `{ slotId }` | `{ ok, slot }` |
| server → clients | `slot:updated` | the changed slot | – |

**Errors:** `400` validation (ValidationPipe, ParseIdPipe, ParseDatePipe, ParseEnumPipe), `401` no/invalid token or internal secret, `403` wrong role or not your appointment, `404` not found, `409` slot taken / already cancelled / paid after cancel, `503` another service is down.

## 4. Database schemas

**appointments_db.appointments**

| Field | Type | Notes |
|---|---|---|
| id | number | unique index, from `counters` |
| patientId, patientName | number, string | from the JWT |
| doctorId, doctorName, specialty | number, string | copied from M1 at booking time |
| serviceId, serviceName, price, durationMinutes | number, string, number, number | copied from M1, so the agreed price never changes |
| slotId | string | id in `slots_db` |
| date, start, end | string | `YYYY-MM-DD`, `HH:mm` |
| startsAt | ISO string | index with `status` (reminders) |
| notes | string | |
| status | `pending_payment` \| `confirmed` \| `cancelled` | |
| paymentStatus | `unpaid` \| `paid` \| `refunded` | set by M3's webhook |
| paymentId | string \| null | from M3 / Stripe |
| createdAt, updatedAt | ISO string | |

**appointments_db.counters**: `{ _id: "appointments", value }`

**slots_db.slots**

| Field | Type | Notes |
|---|---|---|
| id | string | `"<doctorId>-<yyyymmdd>-<hhmm>"`, unique |
| doctorId, date, start, end | number, string | unique index on (doctorId, date, start) |
| startsAt | ISO string | Cairo time converted to UTC |
| status | `free` \| `locked` \| `booked` | |
| lockedBy | number \| null | patient holding or who booked |
| lockExpiresAt | ISO string \| null | index with `status`, for the expiry sweep |
| appointmentId | number \| null | |
| updatedAt | ISO string | |

## 5. Real-time feature — WebSockets (live slot locking)

- **Feature:** on `/book`, when a patient selects a slot it turns amber ("being booked") on every other screen at once, and nobody else can select it. It is freed after 2 minutes, when the patient closes the tab, or when they pick another slot.
- **Why WebSockets:** the server must **push** to many clients the instant something changes, and the client also **sends** actions (lock/unlock) on the same channel. Polling would leave a window where two patients pick the same slot; SSE is one-way only.
- **No double booking:** a lock and a booking are each a single atomic `findOneAndUpdate` with the condition "status is free (or locked by me, or the lock expired)". If two patients click in the same millisecond, MongoDB applies only one; the other gets an error.
- **Event flow:**
  1. The browser connects to `/slots` with its JWT and sends `join {doctorId, date}`. It joins the room `doctor:1:2026-12-14` and gets the slots.
  2. Click → `lock {slotId}`. The service sets `status=locked, lockedBy, lockExpiresAt` and emits `slot:updated` to the room.
  3. Confirm → `POST /appointments` (HTTP). appointments-service checks M1, then calls `POST /slots/:id/book`. The slot becomes `booked` and is pushed to the room.
  4. Every 10 s the service frees expired locks and pushes them. On disconnect it frees the patient's lock.
- **How to test:** open `/book` in two browsers with two patient tokens, same doctor and day. Click a slot in the first: the second shows it as "being booked" immediately and cannot click it. Confirm in the first: it shows "Booked" in the second. Close the first tab before confirming: the slot becomes free again in the second.

## 6. Next.js pages

| Page | Method | Reason |
|---|---|---|
| `/book` | **CSR** (`'use client'`) + WebSocket | Keeps an open socket and the patient's token, changes every second, so nothing useful to pre-render. |
| `/appointments` | **SSR** (`dynamic = 'force-dynamic'`, `cache: 'no-store'`, token from cookie) | Private and different for each user, and must be current (a payment can confirm an appointment at any time). |
| `/booking-policy` | **SSG** (`dynamic = 'force-static'`) | Same for everyone and only changes when the clinic edits it. |
| `/doctors/[id]/schedule` | **ISR** (`revalidate = 60`, `generateStaticParams`) | Public and visited often; a count of free slots that is up to 60 s old is fine (the exact live state is on `/book`). |

`next build` confirms it: `ƒ /appointments`, `○ /booking-policy`, `○ /book`, `● /doctors/1/schedule 1m`.

## 7. NestJS building blocks

| Block | Where |
|---|---|
| Controller | `appointments/appointments.controller.ts`, `webhooks/webhooks.controller.ts`, `slots/slots.controller.ts`, `health.controller.ts` |
| WebSocket gateway | `slots/slots.gateway.ts` (`@WebSocketGateway`, `@SubscribeMessage('join' / 'lock' / 'unlock')`) |
| Service | `appointments/appointments.service.ts`, `slots/slots.service.ts`, `database.ts`; HTTP clients in `integrations/` (catalog, slots, events) |
| Module | `app.module.ts`, `appointments/appointments.module.ts`, `slots/slots.module.ts` |
| Pipes | Global `ValidationPipe`; custom `ParseIdPipe` and `ParseDatePipe`; built-in `ParseEnumPipe` (`?status=`), `ParseIntPipe` + `DefaultValuePipe` (`?hours=`, `?days=`) |
| Interceptor | `common/interceptors/logging.interceptor.ts` (logs time, sets `X-Response-Time`) |
| DTO | `create-appointment.dto.ts`, `cancel-appointment.dto.ts`, `payment-webhook.dto.ts`, `book-slot.dto.ts`, `release-slot.dto.ts` |
| Guard | `JwtAuthGuard` (Bearer JWT **or** `X-Internal-Secret` for other services), `RolesGuard` + `@Roles(...)` including the `service` role |

## 8. Integration with teammates' services

- **M1 Catalog:** before saving, appointments-service calls `GET /doctors/:id/offers/:serviceId` (does the doctor offer it, price, duration). schedule-slots-service calls `GET /doctors/:id` to build the slots from the working days and hours.
- **M3 Payments:** the checkout page reads `GET /appointments/:id` for the price. After Stripe's webhook, payments-service calls `POST /webhooks/payment` with `X-Internal-Secret`. `paid` → `confirmed`; a paid call for a cancelled appointment returns `409` (refund it); retries are safe.
- **M4 Notifications:** appointments-service sends `POST {NOTIFICATIONS_SERVICE_URL}/events` with `X-Internal-Secret` for `appointment.booked`, `appointment.confirmed`, `appointment.cancelled`. The body is `{ type, occurredAt, source, data: { appointmentId, patientId, patientName, doctorId, doctorName, serviceName, date, start, startsAt, price, status, paymentStatus } }`; doctor and service names are included so M4 never needs M1. If M4 is down the booking still succeeds. For reminders, M4 calls `GET /appointments/upcoming?hours=24`.
- **Team API Gateway (owned by M2):** `booking.controller.ts` forwards `/appointments` and `/slots`; each member adds a controller and their URLs in `SERVICES`. The webhook is not exposed on the gateway, and the WebSocket goes directly to schedule-slots-service (the gateway forwards HTTP only).
- **Inside M2:** appointments-service → schedule-slots-service (`GET /slots/:id`, `POST /slots/:id/book`, `POST /slots/:id/release`).

## 9. Deployment

| App | Platform | URL |
|---|---|---|
| appointments-service | Vercel (NestJS preset, Node 24) | `https://<...>.vercel.app` |
| schedule-slots-service | **Render** Web Service (Node 24) — needs a long-running server for WebSockets and the lock sweep, which Vercel Functions cannot keep | `https://<...>.onrender.com` |
| API Gateway | Vercel | `https://<...>.vercel.app` |
| Frontend | Vercel (Next.js) | `https://<...>.vercel.app` |

Render: Root Directory `backend/schedule-slots-service`, Build `npm install && npm run build`, Start `npm start`. The free plan sleeps after inactivity, so open `/health` once before a demo.

**Environment variable names**
- appointments-service: `PORT`, `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET`, `INTERNAL_SECRET`, `DOCTORS_SERVICE_URL`, `SLOTS_SERVICE_URL`, `NOTIFICATIONS_SERVICE_URL`
- schedule-slots-service: `PORT`, `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET`, `INTERNAL_SECRET`, `DOCTORS_SERVICE_URL`, `FRONTEND_ORIGIN`, `SLOT_LOCK_MS`, `SLOT_MINUTES`
- gateway (my part): `APPOINTMENTS_SERVICE_URL`, `SLOTS_SERVICE_URL`
- frontend: `NEXT_PUBLIC_SLOTS_WS_URL`

## 10. Run and test locally

See `README.md`. Start order: medical-services → doctors → schedule-slots → appointments → gateway → frontend. Tokens: `node scripts/make-dev-token.mjs patient 5` and `patient 6` (two different patients).

**Screenshots to add:**
- [ ] `/health` on the gateway with appointments and slots `up`
- [ ] `/book` in two browsers: slot held in one, "Being booked" in the other
- [ ] The network tab → WS → Messages showing `lock` and `slot:updated`
- [ ] `/book` after confirming (appointment #, "Pay now")
- [ ] `/appointments` (SSR) showing "Waiting for payment", then "Confirmed" after the webhook
- [ ] `/booking-policy` (SSG) and `/doctors/1/schedule` (ISR)
- [ ] A `409` (slot taken) and a `401`/`403` response
- [ ] Atlas showing `appointments_db` and `slots_db`
- [ ] The `next build` output showing ƒ / ○ / ●

**Known limitation:** slots are 30 minutes; a 60-minute service books one 30-minute slot.


## 11. Integration guide for teammates (no keys, no waiting for M2)

Everything M3, M4, the gateway owner and the frontend owner need to plug into M2 is on this page. You can build and test **without running M2, M1 or MongoDB**, and without any private key.

### 11.1 Dev values (safe to use, they are the defaults in every `.env.example`)

| Variable | Local dev value | Used for |
|---|---|---|
| `JWT_SECRET` | `change-me-shared-team-secret` | Signs and checks user tokens (HS256). Same value in every service. |
| `INTERNAL_SECRET` | `change-me-internal-secret` | Header `X-Internal-Secret` on service-to-service calls. Same value in every service. |
| `APPOINTMENTS_SERVICE_URL` | `http://localhost:4201` | M2 appointments |
| `SLOTS_SERVICE_URL` | `http://localhost:4202` | M2 slots (HTTP + WebSocket) |

These are development placeholders, not real secrets. **The deployed services use different, private values**: if you want to call the deployed M2, ask M2 for the deployed `INTERNAL_SECRET` in the team chat (it is never written in a document or in GitHub).

**Test user token** (no Auth service needed): `node scripts/make-dev-token.mjs patient 5`. The token payload is `{ sub, name, role: "patient" | "doctor" | "admin", doctorId? }`.

### 11.2 M3 — Payments

| Step | Call | Notes |
|---|---|---|
| 1. Read the price at checkout | `GET {APPOINTMENTS_SERVICE_URL}/appointments/:id` with `X-Internal-Secret` | Use `price`, `status`, `serviceName`. Only charge when `status` is `pending_payment`. |
| 2. After Stripe confirms | `POST {APPOINTMENTS_SERVICE_URL}/webhooks/payment` with `X-Internal-Secret` | Body: `{ "appointmentId": 2, "paymentId": "pi_123", "status": "paid", "amount": 600 }` |

`status` is `paid`, `failed` or `refunded`. Results: `200 { received: true, appointment }` (safe to send again, the same payment never applies twice), `404` unknown appointment, `409` the appointment was cancelled before payment, so **refund it**, `401` wrong secret.

```bash
curl -X POST http://localhost:4201/webhooks/payment \
  -H "Content-Type: application/json" -H "X-Internal-Secret: change-me-internal-secret" \
  -d '{"appointmentId":1,"paymentId":"pi_test_1","status":"paid","amount":600}'
```

**Without M2 running:** start the fake M2 (`node scripts/mock-m2-for-m3.mjs`). It answers the two calls above on port 4201. Appointment `1` is pending (pay it), appointment `2` is cancelled (you get the `409`).

### 11.3 M4 — Notifications

M2 calls **your** service: `POST {NOTIFICATIONS_SERVICE_URL}/events` with header `X-Internal-Secret`. If your service is down, the booking still succeeds (M2 only logs the failure), so nothing breaks while you build.

```json
{
  "type": "appointment.booked",
  "occurredAt": "2026-12-16T09:00:00.000Z",
  "source": "appointments-service",
  "data": {
    "appointmentId": 1, "patientId": 5, "patientName": "Dev patient",
    "doctorId": 1, "doctorName": "Dr. Mona Hassan",
    "serviceId": 1, "serviceName": "General checkup",
    "date": "2026-12-20", "start": "10:00", "startsAt": "2026-12-20T08:00:00.000Z",
    "price": 600, "status": "pending_payment", "paymentStatus": "unpaid"
  }
}
```

| `type` | When | `status` / `paymentStatus` |
|---|---|---|
| `appointment.booked` | A patient books a slot | `pending_payment` / `unpaid` |
| `appointment.confirmed` | M3 reports `paid` | `confirmed` / `paid` |
| `appointment.cancelled` | The patient or an admin cancels | `cancelled` |

Doctor and service names are inside the event, so you never need to call M1. Answer with any `2xx`. For **reminders**, call `GET {APPOINTMENTS_SERVICE_URL}/appointments/upcoming?hours=24` with `X-Internal-Secret`: it returns the confirmed appointments that start in the next 24 hours (each has `startsAt`, `patientId`, `patientName`, `doctorName`, `serviceName`).

**Without M2 running:** `node scripts/send-sample-events-to-m4.mjs http://localhost:4204` (script in `scripts/`) sends the three events above to your service.

### 11.4 Gateway and frontend owners

- Gateway `.env`: add `APPOINTMENTS_SERVICE_URL` and `SLOTS_SERVICE_URL`. Copy `booking.controller.ts` (it forwards `/appointments` and `/slots`) and the two `SERVICES` entries in `gateway.service.ts`. Do **not** expose `/webhooks/payment` on the gateway.
- Frontend `.env.local`: add `NEXT_PUBLIC_SLOTS_WS_URL` (local `http://localhost:4202`). The WebSocket goes straight to schedule-slots-service, not through the gateway.
- schedule-slots-service needs `FRONTEND_ORIGIN` (the frontend's URL) or the browser blocks the WebSocket (CORS).
- M1: nothing to change. M2 only reads `GET /doctors/:id` and `GET /doctors/:id/offers/:serviceId`.

### 11.5 If something fails

| You see | Cause | Fix |
|---|---|---|
| `401 Invalid internal secret` | `INTERNAL_SECRET` differs between the two services | Use the same value on both sides |
| `401 Invalid or expired token` | Token signed with another `JWT_SECRET` | Same `JWT_SECRET` everywhere, or make a new dev token |
| `409` on `/webhooks/payment` | Appointment was cancelled | Refund the payment |
| `409` on booking | Slot already taken | Pick another slot |
| `503` | M1 or the slots service is down | Start it, check its `/health` |
| WebSocket blocked in the browser | `FRONTEND_ORIGIN` missing on schedule-slots-service | Set it to the frontend URL |
| First request to the deployed slots service is slow | Render free plan was asleep | Open `/health` once |

Both stand-in scripts are in the `scripts/` folder of the repo: `mock-m2-for-m3.mjs` and `send-sample-events-to-m4.mjs`.
