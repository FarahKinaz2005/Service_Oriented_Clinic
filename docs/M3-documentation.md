# CS425 Team Project — M3 Documentation (Payments)

**Student:** Malak Fathallah · **ID:** 240307
**Project:** CS425 Clinic · **GitHub:** https://github.com/FarahKinaz2005/Service_Oriented_Clinic

---

## 1. Overview

| Service | Port | Database | Purpose |
|---|---|---|---|
| **payments-service** | 4301 | `payments_db` | Pays an appointment, receives the result through a webhook, confirms the appointment in M2, and handles refunds. |
| **invoices-service** | 4302 | `invoices_db` | Creates and stores one invoice for each successful payment. |

The payment provider is a fake provider, as in Lab 7 (Part 5). It sends events signed with HMAC-SHA256. Test cards: `4242 4242 4242 4242` succeeds and `4000 0000 0000 0002` is declined.

## 2. Architecture diagram

```mermaid
flowchart TB
  B[Browser - Next.js] -->|/payments /invoices| G[API Gateway]
  G --> PS[payments-service]
  G --> IS[invoices-service]
  G -->|/medical-services| M1[M1 medical-services]
  PS -->|card| PR[Payment provider - fake]
  PR -->|WEBHOOK POST /webhooks/provider + x-signature| PS
  PS -->|GET /appointments/:id, POST /webhooks/payment| M2[M2 appointments-service]
  PS -->|POST /invoices, PATCH /invoices/:id/status| IS
  PS -->|POST /events| M4[M4 notifications]
  PS --- PDB[(payments_db)]
  IS --- IDB[(invoices_db)]
```

## 3. API endpoints

### payments-service

| Method | Path | Auth | Purpose | Request | Response |
|---|---|---|---|---|---|
| POST | `/payments/checkout` | patient | Create the payment for an appointment | `{"appointmentId":1}` | `201 {"id":1,"paymentId":"pay_1","amount":600,"status":"pending"}` |
| POST | `/payments/:id/pay` | patient | Send the card to the provider | `{"cardHolder":"Ali","cardNumber":"4242424242424242","expiry":"12/30","cvc":"123"}` | `200 {"id":1,"status":"paid","invoiceNumber":"INV-2026-0001"}` |
| POST | `/webhooks/provider` | x-signature | Webhook from the provider | `{"eventId":"evt_1","type":"payment.succeeded","paymentId":"pay_1","amount":600,"currency":"EGP","occurredAt":"..."}` | `200 {"received":true,"status":"paid"}` |
| POST | `/payments/:id/refund` | admin | Refund a payment | `{"reason":"Doctor unavailable"}` | `200 {"id":1,"status":"refunded"}` |
| POST | `/payments/:id/invoice` | admin | Retry creating the invoice | – | `200 {"id":1,"invoiceNumber":"INV-2026-0001"}` |
| GET | `/payments?status=` | patient / admin | List payments | – | `[{"id":1,"status":"paid"}]` |
| GET | `/payments/:id` | owner / admin | One payment | – | `{"id":1,...}` |
| GET | `/payments/appointment/:id` | owner / admin | Payment of an appointment | – | `{"id":1,...}` |
| GET | `/payments/:id/events` | owner / admin | Webhook events received | – | `[{"type":"payment.succeeded","result":"paid"}]` |
| GET | `/health` | public | Health check | – | `{"status":"ok"}` |

### invoices-service

| Method | Path | Auth | Purpose | Request | Response |
|---|---|---|---|---|---|
| POST | `/invoices` | internal | Create an invoice (once per payment) | `{"paymentId":"pay_1","appointmentId":1,"patientId":5,"amount":600,...}` | `201 {"id":1,"number":"INV-2026-0001","status":"paid"}` |
| GET | `/invoices?status=` | patient / admin | List invoices | – | `[{"id":1,"number":"INV-2026-0001"}]` |
| GET | `/invoices/:id` | owner / admin | One invoice | – | `{"id":1,...}` |
| GET | `/invoices/payment/:paymentId` | internal / admin | Invoice of a payment | – | `{"id":1,...}` |
| PATCH | `/invoices/:id/status` | internal / admin | Mark as refunded | `{"status":"refunded"}` | `200 {"id":1,"status":"refunded"}` |
| GET | `/health` | public | Health check | – | `{"status":"ok"}` |

**Errors:** `400` invalid data, `401` invalid token or signature, `403` wrong role, `404` not found, `409` already paid or not payable, `503` another service is down.

## 4. Database schemas

**payments_db.payments:** `id`, `paymentId` (`pay_<id>`), `appointmentId`, `patientId`, `patientName`, `doctorName`, `serviceName`, `appointmentDate`, `appointmentStart`, `amount`, `currency`, `status` (`pending` | `paid` | `failed` | `refunded`), `attempts`, `cardLast4`, `failureReason`, `refundReason`, `invoiceId`, `invoiceNumber`, `createdAt`, `updatedAt`, `paidAt`, `refundedAt`

**payments_db.webhook_events:** `eventId` (unique), `type`, `paymentId`, `amount`, `result`, `receivedAt`

**invoices_db.invoices:** `id`, `number` (`INV-2026-0001`, unique), `paymentId` (unique), `appointmentId`, `patientId`, `patientName`, `doctorName`, `serviceName`, `appointmentDate`, `appointmentStart`, `amount`, `currency`, `cardLast4`, `status` (`paid` | `refunded`), `issuedAt`, `refundedAt`

Each database also has a `counters` collection for numeric IDs.

## 5. Real-time feature: Webhooks

**Why:** the payment result is decided on the provider's server at an unknown time. With a webhook, the provider tells us immediately, with no polling. It is plain HTTP, so it works on Vercel.

**Event flow:**
1. The patient opens `/checkout/:id`. payments-service reads the price from M2 and creates the payment.
2. The patient presses **Pay**, and the card goes to the provider.
3. The provider sends `POST /webhooks/provider` with `x-signature`.
4. payments-service verifies the signature, then:
   - **succeeded** → tells M2 `paid` (the appointment becomes confirmed), creates the invoice, and notifies M4.
   - **succeeded but M2 returns 409** (the appointment was cancelled) → automatic refund.
   - **failed** → the payment is marked failed, and the patient can retry.
5. It answers `200`.

**Security:** HMAC-SHA256 signature on the raw body (`rawBody: true`), a duplicate `eventId` is ignored, and the amount must match.

**How to test:**
- Browser: on `/checkout/1`, pay with the declined card, then the success card. The page shows the webhook events.
- Terminal:
  ```bash
  node scripts/fake-payment-provider.mjs 1 600                  # 200
  node scripts/fake-payment-provider.mjs 1 600 --wrong-secret   # 401
  node scripts/fake-payment-provider.mjs 1 600 --twice          # duplicate
  ```

## 6. Next.js pages

| Page | Method | Reason |
|---|---|---|
| `/checkout/[appointmentId]` | **CSR** (`'use client'`) | Private and interactive (card form) |
| `/invoices` | **SSR** (`force-dynamic`) | Private, and must always be up to date |
| `/refund-policy` | **SSG** (`force-static`) | Fixed text |
| `/pricing` | **ISR** (`revalidate = 60`) | Prices from M1, which change rarely |

## 7. NestJS building blocks

| Block | payments-service | invoices-service |
|---|---|---|
| Controller | `payments.controller.ts`, `webhooks.controller.ts` | `invoices.controller.ts` |
| Service | `payments.service.ts`, `fake-provider.client.ts`, `integrations/*.client.ts` | `invoices.service.ts` |
| Module | `app.module.ts`, `payments.module.ts` | `app.module.ts`, `invoices.module.ts` |
| Pipes | `ValidationPipe`, `ParseIdPipe`, `ParseEnumPipe` | `ValidationPipe`, `ParseIdPipe`, `ParseEnumPipe` |
| Interceptor | `logging.interceptor.ts` | `logging.interceptor.ts` |
| DTO | `create-checkout.dto.ts`, `pay.dto.ts`, `refund.dto.ts`, `provider-event.dto.ts` | `create-invoice.dto.ts`, `update-invoice-status.dto.ts` |
| Guard | `jwt-auth.guard.ts`, `roles.guard.ts`, `webhook-signature.guard.ts` | `jwt-auth.guard.ts`, `roles.guard.ts` |

## 8. Integration

| With | How |
|---|---|
| M2 Booking | `GET /appointments/:id` (price) and `POST /webhooks/payment` (confirms the appointment), with `X-Internal-Secret` |
| M1 Catalog | `/pricing` reads `GET /medical-services` |
| M4 Notifications | `POST /events` (`payment.succeeded`, `payment.refunded`) |
| API Gateway | `payments.controller.ts` forwards `/payments` and `/invoices` |

## 9. Deployment

| App | Platform | URL |
|---|---|---|
| payments-service | Vercel | `https://<...>.vercel.app` |
| invoices-service | Vercel | `https://<...>.vercel.app` |
| Databases | MongoDB Atlas | `payments_db`, `invoices_db` |

**Environment variables:**
- payments-service: `PORT`, `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET`, `INTERNAL_SECRET`, `WEBHOOK_SECRET`, `PAYMENT_WEBHOOK_URL`, `APPOINTMENTS_SERVICE_URL`, `INVOICES_SERVICE_URL`, `NOTIFICATIONS_SERVICE_URL`
- invoices-service: `PORT`, `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET`, `INTERNAL_SECRET`
- gateway: `PAYMENTS_SERVICE_URL`, `INVOICES_SERVICE_URL`

## 10. Run locally

1. `npm install` in `backend/payments-service` and `backend/invoices-service`, then copy `.env.example` to `.env`.
2. Add `PAYMENTS_SERVICE_URL` and `INVOICES_SERVICE_URL` to the gateway's `.env`.
3. Start invoices-service, then payments-service, then the gateway and the frontend (`npm run start:dev` / `npm run dev`).
4. Token: `node scripts/make-dev-token.mjs patient 5`, then open `/checkout/1`.

### Screenshots

| | |
|---|---|
| ![](screenshots/m3/1-appointments-waiting-for-payment.png) Before payment | ![](screenshots/m3/2-checkout-form-csr.png) Checkout (CSR) |
| ![](screenshots/m3/3-checkout-card-declined.png) Declined card | ![](screenshots/m3/4-checkout-paid-webhook-events.png) Paid + webhook events |
| ![](screenshots/m3/5-appointments-confirmed-by-webhook.png) Confirmed by the webhook | ![](screenshots/m3/6-invoices-ssr-patient.png) Invoices (SSR) |
| ![](screenshots/m3/7-pricing-isr.png) Pricing (ISR) | ![](screenshots/m3/8-refund-policy-ssg.png) Refund policy (SSG) |
| ![](screenshots/m3/9-invoices-admin-after-refund.png) Refund (admin) | |
