# CS425 Clinic

Clinic booking system for the CS425 team project. This repo contains **M1 (Catalog)** and **M2 (Booking)**, plus the shared gateway and frontend:

| Folder | Owner | Counts for grading? |
|---|---|---|
| `backend/doctors-service` | M1 | Yes (microservice 1, `doctors_db`) |
| `backend/medical-services-service` | M1 | Yes (microservice 2, `medical_services_db`) |
| `frontend` (Next.js shell + M1 pages) | M1 shell, everyone adds pages | Shell no, M1 pages yes |
| `backend/appointments-service` | M2 | Yes (microservice 1, `appointments_db`) |
| `backend/schedule-slots-service` | M2 | Yes (microservice 2, `slots_db`, WebSocket) |
| `backend/api-gateway` | Team gateway, owned by M2. Everyone adds a controller | No |
| `docs/M1-documentation.md`, `docs/M2-documentation.md` | M1, M2 | Yes (the 10 required sections) |
| `backend/payments-service` | M3 | Yes (microservice 1, `payments_db`, webhook) |
| `backend/invoices-service` | M3 | Yes (microservice 2, `invoices_db`) |
| `docs/M3-documentation.md` | M3 | Yes |
| `backend/support-tickets-service` | M5 | Yes (`support_db`, long polling) |
| `backend/health-quiz-service` | M5 | Yes (`quiz_db`) |
| `docs/M5-documentation.md` | M5 | Yes |
| `backend/products-service` | M6 | Yes (`products_db`) |
| `backend/orders-service` | M6 | Yes (`orders_db`, WebSocket) |
| `docs/M6-documentation.md` | M6 | Yes |

Same stack and versions as the labs: NestJS 12 (native ESM, `.js` imports, Node 24), native `mongodb` driver on Atlas, Next.js 16.

## Ports

| App | Port |
|---|---|
| Next.js | 3000 |
| API Gateway | 4000 |
| doctors-service | 4101 |
| medical-services-service | 4102 |
| appointments-service | 4201 |
| schedule-slots-service (HTTP + WebSocket) | 4202 |
| payments-service (M3, webhook) | 4301 |
| invoices-service (M3) | 4302 |
| support-tickets-service (M5) | 4501 |
| health-quiz-service (M5) | 4502 |
| products-service (M6) | 4601 |
| orders-service (HTTP + WebSocket, M6) | 4602 |

Teammates: please use 42xx (M2), 43xx (M3), … so nothing collides.

## Run locally

1. In each of the 4 folders: `npm install`
2. Copy every `.env.example` to `.env` (frontend: `.env.local.example` → `.env.local`) and put the real Atlas password in both services. Use the **same `JWT_SECRET`** as the Auth Service.
3. Start, each in its own terminal, in this order:
   ```bash
   cd backend/medical-services-service && npm run start:dev
   cd backend/doctors-service && npm run start:dev
   cd backend/api-gateway && npm run start:dev
   cd frontend && npm run dev
   ```
4. Open http://localhost:4000/health. It should show all `up`.
5. Get an admin token (until the Auth Service is ready):
   ```bash
   node scripts/make-dev-token.mjs admin          # admin
   node scripts/make-dev-token.mjs doctor 1       # doctor whose doctorId is 1
   ```
   Paste it on http://localhost:3000/admin/catalog → **Save token**.
6. Real-time test: open `/doctors/live` in one tab and `/admin/catalog` in another. Click **busy** on a doctor. The live tab changes within 5 seconds.

> SSG/ISR note: `/services` is built at `next build`. If the gateway is not running during the build, the page builds empty. In dev mode (`npm run dev`) every page is rendered on request, so test SSG/ISR with `npm run build && npm start`.

## Deploy (Vercel, same as Lab 8)

Short polling is plain HTTP, so **all M1 parts work on Vercel Functions**.

Order: `medical-services-service` → `doctors-service` → gateway → frontend → gateway again (CORS).

1. Push the repo to GitHub. On Vercel, **Import single project** once per folder.
2. Root Directory = the folder; preset **NestJS** for backends, **Next.js** for the frontend; Node.js version **24.x**.
3. Env vars (names only in the docs, never values):
   - medical-services-service: `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET`
   - doctors-service: the same three + `MEDICAL_SERVICES_URL`
   - gateway: `DOCTORS_SERVICE_URL`, `MEDICAL_SERVICES_URL`, `FRONTEND_ORIGIN`
   - frontend: `NEXT_PUBLIC_API_URL` (baked in at build time, so redeploy after changing it)
4. In Atlas → Network Access, allow `0.0.0.0/0`, because Vercel has no fixed IP.
5. Open `<gateway>/health`. Everything should be `up`.

## Endpoints (full table in `docs/M1-documentation.md`)

```
GET    /doctors?specialty=           public
GET    /doctors/specialties          public
GET    /doctors/status?since=ISO     public   <- short polling
GET    /doctors/:id                  public
GET    /doctors/:id/offers/:svcId    public   <- for M2 (Booking)
POST   /doctors                      admin
PATCH  /doctors/:id                  admin
PATCH  /doctors/:id/status           admin, or the doctor himself
DELETE /doctors/:id                  admin

GET    /medical-services?category=&all=true
GET    /medical-services/categories
GET    /medical-services/:id
POST | PATCH | DELETE /medical-services[/:id]   admin
```

## For teammates

- **JWT format** the guards expect: `{ sub, role: 'patient'|'doctor'|'admin', doctorId? }`, HS256 signed with `JWT_SECRET`. M3 (Auth), please put `doctorId` in doctor tokens.
- **M2 (Booking):** before creating an appointment, call `GET /doctors/:id/offers/:serviceId`. It returns `offers`, the doctor's days/hours/status, and the service price/duration.
- **Gateway (M2):** copy `catalog.controller.ts` and the two `SERVICES` entries in `gateway.service.ts` into the team gateway.

## M2 (Booking) — run and test

1. `npm install` in `backend/appointments-service` and `backend/schedule-slots-service`, copy their `.env.example` → `.env`, put the Atlas password in both. Use the **same `JWT_SECRET`** and the **same `INTERNAL_SECRET`** in both (and later in M3/M4).
2. Gateway `.env`: add `APPOINTMENTS_SERVICE_URL=http://localhost:4201` and `SLOTS_SERVICE_URL=http://localhost:4202`. Frontend `.env.local`: add `NEXT_PUBLIC_SLOTS_WS_URL=http://localhost:4202`.
3. Start order: medical-services → doctors → **schedule-slots** → **appointments** → gateway → frontend.
   ```bash
   cd backend/schedule-slots-service && npm run start:dev
   cd backend/appointments-service && npm run start:dev
   ```
4. `http://localhost:4000/health` should show `appointments` and `slots` as `up`.
5. Two patients: `node scripts/make-dev-token.mjs patient 5` and `... patient 6`. Open `/book` in a normal window and in a private window, save one token in each.
6. Pick the same doctor and day in both. Click a slot in one: it turns amber in the other at once. Confirm → appointment created as **Waiting for payment**.
7. Until M3 is ready, simulate the payment: `node scripts/fake-payment-webhook.mjs <appointmentId>`. Reload `/appointments`: **Confirmed**.

**Deploy:** appointments-service on Vercel like M1. **schedule-slots-service on Render** (WebSockets need a server that stays running; Vercel Functions can't). Full details in `docs/M2-documentation.md`.

### For teammates (M2)

- **M3:** checkout reads `GET /appointments/:id` (price). After Stripe, call `POST {APPOINTMENTS_SERVICE_URL}/webhooks/payment` with header `X-Internal-Secret` and `{ appointmentId, paymentId, status: "paid" | "failed" | "refunded", amount }`. Safe to retry. `409` = appointment was cancelled → refund.
- **M4:** expose `POST /events` (header `X-Internal-Secret`). You will receive `appointment.booked`, `appointment.confirmed`, `appointment.cancelled` with `data: { appointmentId, patientId, patientName, doctorId, doctorName, serviceName, date, start, startsAt, price, ... }`. For reminders: `GET {APPOINTMENTS_SERVICE_URL}/appointments/upcoming?hours=24` with `X-Internal-Secret`.
- **Gateway:** copy `booking.controller.ts` as a pattern: one controller per member + your URLs in `SERVICES` in `gateway.service.ts`.
- **No M2 needed to start:** M3 runs `node scripts/mock-m2-for-m3.mjs` (fake M2 on port 4201). M4 runs `node scripts/send-sample-events-to-m4.mjs http://localhost:4204` (sends the 3 real events to your service).
- Full contract, payloads and troubleshooting: `docs/M2-documentation.md`, section 11. Local dev uses the default secrets from each `.env.example`; the deployed `INTERNAL_SECRET` is shared privately by M2.

## M3 (Payments) — run and test

1. `npm install` in `backend/payments-service` and `backend/invoices-service`, copy their `.env.example` → `.env`, put the Atlas password in both. Use the **same `JWT_SECRET`** and the **same `INTERNAL_SECRET`** as M2.
2. Gateway `.env`: add `PAYMENTS_SERVICE_URL=http://localhost:4301` and `INVOICES_SERVICE_URL=http://localhost:4302`.
3. Start order: invoices → payments → gateway → frontend. M2 can be the real appointments-service or `node scripts/mock-m2-for-m3.mjs`.
   ```bash
   cd backend/invoices-service && npm run start:dev
   cd backend/payments-service && npm run start:dev
   ```
4. `http://localhost:4000/health` should show `payments` and `invoices` as `up`.
5. `node scripts/make-dev-token.mjs patient 5`, then open `/checkout/1`. Test card `4242 4242 4242 4242` succeeds, `4000 0000 0000 0002` is declined.
6. Webhook from the terminal (plays the payment provider, like Lab 7): `node scripts/fake-payment-provider.mjs 1 600` → `200`, add `--wrong-secret` → `401`.

Pages: `/checkout/[appointmentId]` (CSR), `/invoices` (SSR), `/refund-policy` (SSG), `/pricing` (ISR).

**Deploy:** both services on Vercel (webhooks are plain HTTP). Set `PAYMENT_WEBHOOK_URL` to `https://<payments>.vercel.app/webhooks/provider`. The webhook is not exposed on the gateway. Full details in `docs/M3-documentation.md`.


## Auth Service (login / signup)

`backend/auth-service` (port 4001, database `auth_db`) is the only service that **signs** the JWT. Every other service only verifies it with the same `JWT_SECRET`.

- `POST /auth/register` `{ name, email, password }` creates a **patient** and returns `{ token, user }`.
- `POST /auth/login` `{ email, password }` returns `{ token, user }`.
- `GET /auth/me` (token) returns the account.
- `POST /auth/users` and `GET /auth/users` (admin only): create doctor / admin accounts (`role: "doctor"` needs `doctorId` from M1) and list accounts.
- Token payload: `sub` (user id, starts at 1000), `name`, `email`, `role`, `doctorId` (doctors only). Valid 24 hours.
- Optional first admin: set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the auth-service `.env` (created at startup if no admin exists).
- Frontend: `/login` and `/signup`; the nav shows the logged-in user and Logout. `scripts/make-dev-token.mjs` still works for tests.
- Gateway: add `AUTH_SERVICE_URL` (see `backend/api-gateway/.env.example`).

## M6 (Pharmacy): run and test

Services: `backend/products-service` (port 4601, `products_db`) and `backend/orders-service` (port 4602, `orders_db`, WebSocket).

1. Run `npm install` in both, and copy `.env.example` to `.env`.
2. Gateway `.env`: add `PRODUCTS_SERVICE_URL` and `ORDERS_SERVICE_URL`.
3. Frontend `.env.local`: add `NEXT_PUBLIC_ORDERS_WS_URL=http://localhost:4602`.
4. Start auth, products, orders, support-tickets, the gateway and the frontend.

Pages: `/orders/[id]/track` (CSR), `/orders` (SSR), `/pharmacy/about` (SSG), `/pharmacy` (ISR).
Deploy: products-service on Vercel, orders-service on Render.
Details: `docs/M6-documentation.md`.
