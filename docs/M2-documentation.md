# CS425 Team Project — M2 Documentation (Booking)

| Student | ID | Project | GitHub |
|---|---|---|---|
| Retag | 248727 | CS425 Clinic (M2: Booking) | [FarahKinaz2005/Service_Oriented_Clinic](https://github.com/FarahKinaz2005/Service_Oriented_Clinic) |

---

## 1. Overview of my microservices

I own the clinic's booking subsystem: two NestJS microservices, each with its own MongoDB database on Atlas. I also own the shared **Team API Gateway** (`backend/api-gateway`) and built the four Next.js booking pages (`/book`, `/appointments`, `/booking-policy`, `/doctors/[id]/schedule`).

| Service | Database | Purpose |
|---|---|---|
| **appointments-service** | `appointments_db` | Patients' appointments: create (book), list, and cancel. Stores appointment status (`pending_payment` → `confirmed` / `cancelled`) and the payment state (`unpaid` / `paid` / `refunded`) reported by M3 through a webhook. |
| **schedule-slots-service** | `slots_db` | Doctors' time slots (30 minutes each), generated from each doctor's working days and hours in M1. Runs the **Socket.IO WebSocket** gateway that locks a slot live while a patient is booking it. |

`appointments-service` never writes to `slots_db`. It verifies the doctor/service offer against M1 (`doctors-service`) and calls `schedule-slots-service` over HTTP with `X-Internal-Secret` to book or release a slot.

---

## 2. Architecture diagram

**My two services sit behind the API Gateway, each with its own database**  
*Highlighted: M2 services (`appointments-service`, `schedule-slots-service`, `API Gateway`). Dashed: teammates' services.*

```mermaid
flowchart TB
  B[Browser: Next.js frontend] -->|HTTPS| G[API Gateway]
  B <-->|WebSocket socket.io /slots| SL[schedule-slots-service]
  G -->|/appointments/*| AP[appointments-service]
  G -->|/slots/*| SL
  G -->|/doctors/* /medical-services/*| M1[M1: doctors + medical-services]
  AP -->|GET /doctors/:id/offers/:serviceId| M1
  AP -->|GET /slots/:id, POST /slots/:id/book, /release| SL
  SL -->|GET /doctors/:id working days + hours| M1
  M3[M3: payments-service] -.->|POST /webhooks/payment X-Internal-Secret| AP
  AP -.->|POST /events appointment.booked / confirmed / cancelled| M4[M4: notifications-service]
  M4 -.->|GET /appointments/upcoming reminders| AP
  AU[Auth Service] -.->|issues JWTs shared JWT_SECRET| AP
  AU -.->|issues JWTs shared JWT_SECRET| SL
  AP --- ADB[(appointments_db\nMongoDB Atlas)]
  SL --- SDB[(slots_db\nMongoDB Atlas)]
```

The browser calls HTTP routes through the API Gateway and opens the `/slots` WebSocket directly on `schedule-slots-service` (the gateway forwards HTTP only). Both services verify user JWTs with the shared `JWT_SECRET`, and service-to-service endpoints use `X-Internal-Secret`.

---

## 3. API endpoints

The browser calls every HTTP endpoint through the API Gateway using the same paths. Protected endpoints require `Authorization: Bearer <token>`, while internal service-to-service endpoints accept `X-Internal-Secret: <INTERNAL_SECRET>`.

### appointments-service (port 4201)

| Method | Path | Auth | Purpose | Request example | Response example |
|---|---|---|---|---|---|
| POST | `/appointments` | `patient` | Validate M1 offer, atomically book slot, create appointment | `{"doctorId":1,"serviceId":1,"slotId":"1-20261215-1000","notes":"first visit"}` | `201 {"id":2,"status":"pending_payment","paymentStatus":"unpaid","price":600,"doctorName":"Dr. Mona Hassan","date":"2026-12-15","start":"10:00",...}` |
| GET | `/appointments?status=&date=` | `patient` / `doctor` / `admin` | Patient sees own; doctor sees own patients; admin sees all | – | `[{"id":2,"status":"confirmed","price":600,...}]` |
| GET | `/appointments/upcoming?hours=24` | `service` (internal) / `admin` | Confirmed appointments starting in the next 1–168 hours (for M4 reminders) | – | `[{"id":2,"startsAt":"2026-12-15T08:00:00.000Z",...}]` |
| GET | `/appointments/:id` | Owner, the doctor, `admin`, `service` (internal) | Read one appointment (used by M3 checkout for the agreed price) | – | `{"id":2,"price":600,"status":"pending_payment",...}` |
| PATCH | `/appointments/:id/cancel` | `patient` (own) / `admin` | Cancel an upcoming appointment and release its slot | `{"reason":"busy"}` | `{"id":2,"status":"cancelled",...}` |
| POST | `/webhooks/payment` | `service` (internal, M3) | Apply payment status (`paid` / `failed` / `refunded`), idempotent | `{"appointmentId":2,"paymentId":"pi_1","status":"paid","amount":600}` | `200 {"received":true,"appointment":{"status":"confirmed","paymentStatus":"paid",...}}` |
| GET | `/health` | Public | Health check | – | `{"service":"appointments-service","status":"ok"}` |

### schedule-slots-service (port 4202)

| Method | Path | Auth | Purpose | Request example | Response example |
|---|---|---|---|---|---|
| GET | `/slots?doctorId=1&date=2026-12-15` | Public | List slots for one doctor on a date (generated from M1 hours on first request) | – | `[{"id":"1-20261215-1000","start":"10:00","end":"10:30","status":"free",...}]` |
| GET | `/slots/schedule/:doctorId?days=7` | Public | Free/booked counts per day (1–14 days; used by ISR schedule page) | – | `{"doctorId":1,"doctorName":"Dr. Mona Hassan","days":[{"date":"2026-12-15","day":"Tue","working":true,"total":12,"free":11,"booked":1}]}` |
| GET | `/slots/:id` | Public | Read a single slot's current state | – | `{"id":"1-20261215-1000","status":"locked","lockedBy":5,...}` |
| POST | `/slots/:id/book` | `service` (internal) | Atomically book a slot if free, locked by this patient, or lock expired | `{"patientId":5,"appointmentId":2}` | Slot with `status:"booked"` (or `409` if taken) |
| POST | `/slots/:id/release` | `service` (internal) | Release a booked slot back to `free` after cancellation | `{"appointmentId":2}` | Slot with `status:"free"` |
| GET | `/health` | Public | Health check | – | `{"service":"schedule-slots-service","status":"ok"}` |

### WebSocket (`socket.io`, namespace `/slots`, port 4202)

Token is sent in the handshake: `io(url + '/slots', { auth: { token } })`. Clients without a token can join and watch updates, while locking requires a valid `patient` JWT.

| Direction | Event | Payload | Reply (ack) |
|---|---|---|---|
| client → server | `join` | `{ doctorId, date }` | `{ ok: true, slots }` (or `{ ok: false, error }`) |
| client → server | `lock` | `{ slotId }` | `{ ok: true, slot }` (or `{ ok: false, error }`) |
| client → server | `unlock` | `{ slotId }` | `{ ok: true, slot }` (or `{ ok: false, error }`) |
| server → clients | `slot:updated` | Updated `Slot` object | – (broadcast to room `doctor:<doctorId>:<date>`) |
| server → client | `auth:error` | Error message string | – (emitted on invalid handshake token) |

**Error codes:** `400` validation failed (`ValidationPipe`, `ParseIdPipe`, `ParseDatePipe`, `ParseEnumPipe`, `ParseIntPipe`), `401` missing/invalid Bearer JWT or `X-Internal-Secret`, `403` wrong role or not your appointment, `404` resource not found, `409` slot already locked/booked, appointment already cancelled, or payment received after cancel, `503` upstream microservice unreachable.

---

## 4. Database schemas

Each service owns a dedicated database on the same MongoDB Atlas cluster (`Cluster0`).

### `appointments_db.appointments`

Indexes: `id` (unique), `{ patientId: 1, startsAt: -1 }`, `{ doctorId: 1, startsAt: 1 }`, `{ status: 1, startsAt: 1 }`.

| Field | Type | Notes |
|---|---|---|
| `id` | `number` | Unique index; generated from `counters` |
| `patientId`, `patientName` | `number`, `string` | From the patient's JWT (`sub`, `name`) |
| `doctorId`, `doctorName`, `specialty` | `number`, `string`, `string` | Copied from M1 at booking time |
| `serviceId`, `serviceName`, `price`, `durationMinutes` | `number`, `string`, `number`, `number` | Copied from M1 at booking time so the agreed price never changes |
| `slotId` | `string` | Slot identifier in `slots_db` |
| `date`, `start`, `end` | `string` | `"YYYY-MM-DD"`, `"HH:mm"` |
| `startsAt` | `string` (ISO) | Indexed with `status` for M4 upcoming reminders |
| `notes` | `string` | Optional patient notes (max 500 chars) |
| `status` | `"pending_payment" \| "confirmed" \| "cancelled"` | Lifecycle state of the appointment |
| `paymentStatus` | `"unpaid" \| "paid" \| "refunded"` | Updated by M3's payment webhook |
| `paymentId` | `string \| null` | Payment reference from M3 / Stripe |
| `createdAt`, `updatedAt` | `string` (ISO) | Timestamps |

`appointments_db.counters`: `{ _id: "appointments", value: <last id> }`

### `slots_db.slots`

Indexes: `id` (unique), `{ doctorId: 1, date: 1, start: 1 }` (unique), `{ status: 1, lockExpiresAt: 1 }`.

| Field | Type | Notes |
|---|---|---|
| `id` | `string` | `"<doctorId>-<yyyymmdd>-<hhmm>"` (e.g. `"1-20261215-1000"`), unique |
| `doctorId` | `number` | Doctor ID in M1's `doctors_db` |
| `date`, `start`, `end` | `string` | `"YYYY-MM-DD"`, `"HH:mm"` |
| `startsAt` | `string` (ISO) | Cairo time (`+02:00`) converted to UTC ISO |
| `status` | `"free" \| "locked" \| "booked"` | Current availability state |
| `lockedBy` | `number \| null` | Patient ID holding the lock or who booked the slot |
| `lockExpiresAt` | `string \| null` | ISO timestamp; indexed with `status` for the expiry sweep |
| `appointmentId` | `number \| null` | Linked appointment ID in `appointments_db` when booked |
| `updatedAt` | `string` (ISO) | Last state change timestamp |

---

## 5. Real-time feature: WebSockets (live slot locking)

On `/book`, when a patient clicks a free slot, it immediately turns amber (**"Being booked"**) on every other connected screen for that doctor and date, and no other patient can select it. The lock is released automatically after 2 minutes (`SLOT_LOCK_MS=120000`), when the patient selects another slot, or when they close their browser tab.

### Why WebSockets

- **Bidirectional push + commands:** The server must push `slot:updated` immediately to every viewer in the room the instant any slot changes, while clients also send `join`, `lock`, and `unlock` actions on the same connection.
- **No double-click race window:** Short polling would leave a gap where two patients see a slot as free and click it; SSE is server-to-client only.
- **Requires a persistent server:** Because Socket.IO keeps open connections and runs a 10-second interval sweeper (`releaseExpiredLocks`), `schedule-slots-service` is hosted on **Render** rather than serverless Vercel Functions.

### No double booking

Both `lock` and `book` execute a single atomic MongoDB `findOneAndUpdate` requiring the slot to be `free`, already locked by the same `patientId`, or holding an expired lock (`lockExpiresAt < now`). If two patients click in the same millisecond, MongoDB updates the document for only one caller and the other receives a `409 Conflict` / error acknowledgement.

### Event flow

1. The browser connects to `NEXT_PUBLIC_SLOTS_WS_URL + '/slots'` with `{ auth: { token } }` and emits `join { doctorId, date }`, joining room `doctor:<doctorId>:<date>` and receiving the day's slots.
2. Clicking a slot emits `lock { slotId }`. `SlotsService.lock()` unlocks any previous slot held by that patient, sets `status = 'locked'`, `lockedBy`, and `lockExpiresAt`, and broadcasts `slot:updated` to the room via `changes$`.
3. Clicking **Confirm** sends `POST /appointments` (HTTP via API Gateway). `appointments-service` verifies the offer with M1, generates an ID, calls `POST /slots/:id/book` (which emits `slot:updated` with `status = 'booked'`), and saves the appointment as `pending_payment`.
4. Every 10 seconds, `SlotsService` releases expired locks and broadcasts `slot:updated`. On `handleDisconnect`, if the patient has no other open socket, all of their held locks are released.

### How to test

1. Generate two patient tokens: `node scripts/make-dev-token.mjs patient 5` and `node scripts/make-dev-token.mjs patient 6`.
2. Open `/book` in a normal window and a private/incognito window, saving one token in each.
3. Choose the same doctor and date in both windows. Click a slot in Window 1: Window 2 turns it amber immediately and disables it.
4. Confirm in Window 1: Window 2 marks it **Booked**. Or close Window 1 before confirming: Window 2 immediately sees the slot return to **Free**.

---

## 6. Next.js pages and rendering methods

My four pages cover all four Next.js rendering strategies. The `next build` output confirms them: `○ /book`, `○ /booking-policy`, `ƒ /appointments`, `● /doctors/[id]/schedule (1m)`.

| Page | Method | How it is set | Reason |
|---|---|---|---|
| `/book` | **CSR** + WebSocket | `'use client'` + `socket.io-client` | Keeps a live Socket.IO connection and reads the patient's JWT from `localStorage`, updating every second. |
| `/appointments` | **SSR** | `dynamic = 'force-dynamic'`, `cache: 'no-store'`, JWT from `cookies()` | Private per-user list that must always reflect the latest payment/cancellation state on every load. |
| `/booking-policy` | **SSG** | `dynamic = 'force-static'` | Static clinic booking, hold-timer, payment, and cancellation rules; identical for all users. |
| `/doctors/[id]/schedule` | **ISR** | `revalidate = 60` + `generateStaticParams` | Public 7-day slot summary; pre-built for existing doctors and refreshed in the background every 60 seconds. |

---

## 7. NestJS building blocks

Both microservices use NestJS 12 building blocks across `src/`, plus `SlotsGateway` for real-time Socket.IO locking.

| Block | appointments-service | schedule-slots-service |
|---|---|---|
| **Controller** | `appointments/appointments.controller.ts`, `webhooks/webhooks.controller.ts`, `health.controller.ts` | `slots/slots.controller.ts`, `health.controller.ts` |
| **WebSocket Gateway** | – | `slots/slots.gateway.ts` (`@WebSocketGateway({ namespace: '/slots' })`, `@SubscribeMessage('join' \| 'lock' \| 'unlock')`) |
| **Service** | `appointments/appointments.service.ts`, `database.ts`, `integrations/{catalog,slots,events}.client.ts` | `slots/slots.service.ts`, `database.ts` |
| **Module** | `app.module.ts`, `appointments/appointments.module.ts` | `app.module.ts`, `slots/slots.module.ts` |
| **Pipes** | Global `ValidationPipe`; custom `ParseIdPipe`, `ParseDatePipe`; built-in `ParseEnumPipe` (`?status=`), `ParseIntPipe` + `DefaultValuePipe` (`?hours=`) | Global `ValidationPipe`; custom `ParseIdPipe`, `ParseDatePipe`; built-in `ParseIntPipe` + `DefaultValuePipe` (`?days=`) |
| **Interceptor** | `common/interceptors/logging.interceptor.ts` (logs method, path, status, duration, sets `X-Response-Time`) | Same `LoggingInterceptor` applied with `@UseInterceptors` |
| **DTO** | `create-appointment.dto.ts`, `cancel-appointment.dto.ts`, `webhooks/dto/payment-webhook.dto.ts` | `slots/dto/book-slot.dto.ts`, `slots/dto/release-slot.dto.ts` |
| **Guard** | `JwtAuthGuard` (Bearer JWT **or** `X-Internal-Secret` setting `role: 'service'`) + `RolesGuard` + `@Roles(...)` | Same `JwtAuthGuard` + `RolesGuard` + `@Roles('service')` on `/book` and `/release` |

---

## 8. Integration with teammates' services

| With | Direction | How |
|---|---|---|
| **M1 Catalog** (`doctors-service`) | M2 → M1 | `appointments-service` calls `GET /doctors/:id/offers/:serviceId` (`CatalogClient`) to validate the offer and snapshot price/duration. `schedule-slots-service` calls `GET /doctors/:id` to generate slots from working days and hours. |
| **M3 Payments** (`payments-service`) | M3 ↔ `appointments-service` | M3 checkout calls `GET /appointments/:id` to read `price`. After Stripe's webhook, M3 calls `POST /webhooks/payment` with `X-Internal-Secret` and `{ appointmentId, paymentId, status, amount }`. Retries are idempotent; `paid` on a cancelled appointment returns `409`. |
| **M4 Notifications** (`notifications-service`) | `appointments-service` ↔ M4 | `EventsClient` publishes `appointment.booked`, `appointment.confirmed`, and `appointment.cancelled` to `POST {NOTIFICATIONS_SERVICE_URL}/events` (fire-and-forget; booking succeeds even if M4 is down). M4 polls `GET /appointments/upcoming?hours=24` with `X-Internal-Secret` for reminders. |
| **Auth Service** (shared) | Auth → M2 guards | `JwtAuthGuard` and `SlotsGateway` verify HS256 JWTs using the shared `JWT_SECRET` and read `sub`, `name`, `role`, and `doctorId`. |
| **Team API Gateway** (owned by M2) | Browser → Gateway → Services | `BookingController` forwards `/appointments/*` and `/slots/*` (`GatewayService`). `/webhooks/payment` is intentionally omitted from the gateway (internal only), and `/slots` WebSockets connect straight to `schedule-slots-service`. |
| **Inside M2** | `appointments-service` → `schedule-slots-service` | `SlotsClient` calls `GET /slots/:id`, `POST /slots/:id/book`, and `POST /slots/:id/release` using `X-Internal-Secret`. |

---

## 9. Deployment

`appointments-service`, `api-gateway`, and `frontend` deploy to **Vercel** (Node.js 24.x), while `schedule-slots-service` deploys to **Render** as a long-running Web Service so WebSockets and the 10-second lock-expiry sweep stay alive. Both databases live on **MongoDB Atlas** (`Cluster0`, with Network Access allowing `0.0.0.0/0`).

| App | Platform | Root directory | Preset / Build | URL |
|---|---|---|---|---|
| `appointments-service` | Vercel | `backend/appointments-service` | NestJS (Node 24.x) | `https://<appointments-app>.vercel.app` |
| `schedule-slots-service` | Render | `backend/schedule-slots-service` | Build: `npm install && npm run build` · Start: `npm start` | `https://<slots-app>.onrender.com` |
| `API Gateway` | Vercel | `backend/api-gateway` | NestJS (Node 24.x) | `https://<gateway-app>.vercel.app` |
| `Frontend` | Vercel | `frontend` | Next.js (Node 24.x) | `https://<frontend-app>.vercel.app` |

> Note: Render's free tier sleeps after inactivity, so visit `https://<slots-app>.onrender.com/health` once before testing/demoing.

### Environment variable names (values stored in Vercel / Render, never in Git)

| App | Variables |
|---|---|
| `appointments-service` | `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET`, `INTERNAL_SECRET`, `DOCTORS_SERVICE_URL`, `SLOTS_SERVICE_URL`, `NOTIFICATIONS_SERVICE_URL` |
| `schedule-slots-service` | `PORT`, `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET`, `INTERNAL_SECRET`, `DOCTORS_SERVICE_URL`, `FRONTEND_ORIGIN`, `SLOT_LOCK_MS`, `SLOT_MINUTES` |
| `API Gateway` (M2 vars) | `APPOINTMENTS_SERVICE_URL`, `SLOTS_SERVICE_URL`, `FRONTEND_ORIGIN` |
| `Frontend` (M2 var) | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SLOTS_WS_URL` |

---

## 10. Run and test locally

Requires Node.js 24 and a MongoDB Atlas connection string.

1. Install dependencies in each folder (`npm install`):
   `backend/medical-services-service`, `backend/doctors-service`, `backend/schedule-slots-service`, `backend/appointments-service`, `backend/api-gateway`, `frontend`.
2. Copy every `.env.example` to `.env` (`frontend/.env.local.example` → `frontend/.env.local`), and set `MONGODB_URI`, matching `JWT_SECRET`, and matching `INTERNAL_SECRET`.
3. Start each service in its own terminal in order:
   ```powershell
   cd backend\medical-services-service; npm run start:dev   # :4102
   cd backend\doctors-service; npm run start:dev            # :4101
   cd backend\schedule-slots-service; npm run start:dev     # :4202 (HTTP + WebSocket)
   cd backend\appointments-service; npm run start:dev       # :4201
   cd backend\api-gateway; npm run start:dev                # :4000
   cd frontend; npm run dev                                 # :3000
   ```
4. Open `http://localhost:4000/health` — `gateway`, `doctors`, `medical-services`, `appointments`, and `slots` should all show `up`.
5. Generate two patient tokens (`node scripts/make-dev-token.mjs patient 5` and `patient 6`) and test live locking on `/book`.
6. Simulate payment confirmation with `node scripts/fake-payment-webhook.mjs <appointmentId>`, then reload `/appointments` to verify the status changes from **Waiting for payment** to **Confirmed**.

**Expected errors (guards, pipes, and concurrency):** a request with no token or invalid `X-Internal-Secret` returns `401`, a doctor/wrong-patient token returns `403`, a bad `slotId` or `:date` returns `400`, and booking a slot locked/booked by another patient returns `409`.

### Screenshots checklist

- [ ] `/health` on the gateway with `appointments` and `slots` showing `up`
- [ ] `/book` in two browsers: slot held in one, **"Being booked"** in the other
- [ ] Browser DevTools → Network → WS → Messages showing `lock` and `slot:updated`
- [ ] `/book` after confirming (appointment `#` created, **"Waiting for payment"**)
- [ ] `/appointments` (SSR) showing **Waiting for payment**, then **Confirmed** after `fake-payment-webhook.mjs`
- [ ] `/booking-policy` (SSG) and `/doctors/1/schedule` (ISR)
- [ ] A `409` (slot taken) and a `401`/`403` response
- [ ] MongoDB Atlas showing `appointments_db` and `slots_db`
- [ ] `next build` output showing `○` / `●` / `ƒ`

**Known limitation:** slots are fixed at 30 minutes (`SLOT_MINUTES=30`); a 60-minute service still reserves one 30-minute slot.
