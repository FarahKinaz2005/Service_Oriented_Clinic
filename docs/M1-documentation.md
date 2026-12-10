# CS425 Team Project — M1 Documentation (Catalog)

**Student:** Farah Kinaz · **ID:** 248311
**Project:** CS425 Clinic · **GitHub:** `<repo link>`

---

## 1. Overview of my microservices

| Service | Database | Purpose |
|---|---|---|
| **doctors-service** | `doctors_db` | Doctor profiles (specialty, experience, working days and hours, the services each doctor offers) and each doctor's **live status** (available / busy / offline). |
| **medical-services-service** | `medical_services_db` | The clinic's catalogue of treatments (name, category, price in EGP, duration, active flag). |

doctors-service stores only service **IDs**. It asks medical-services-service over HTTP whether an ID exists and fetches the service's details.

## 2. Architecture diagram

```mermaid
flowchart TB
  B[Browser - Next.js on Vercel] -->|HTTPS| G[API Gateway]
  G -->|/doctors/*| D[doctors-service]
  G -->|/medical-services/*| S[medical-services-service]
  D -->|HTTP GET /medical-services/:id| S
  D --- DDB[(doctors_db)]
  S --- SDB[(medical_services_db)]
  A[Auth Service - M3] -. issues JWT, shared JWT_SECRET .-> D
  A -. issues JWT .-> S
  BK[appointments-service - M2] -->|GET /doctors/:id/offers/:serviceId| G
```

## 3. API endpoints

All paths are the same on the gateway and on the service.

### doctors-service

| Method | Path | Auth | Purpose | Request example | Response example |
|---|---|---|---|---|---|
| GET | `/doctors?specialty=Dentistry` | – | List doctors, optional filter | – | `[{"id":1,"name":"Dr. Mona Hassan","specialty":"Dentistry",...}]` |
| GET | `/doctors/specialties` | – | Distinct specialties | – | `["Cardiology","Dentistry"]` |
| GET | `/doctors/status?since=<ISO>` | – | **Short polling** board (only changed doctors when `since` is given) | – | `{"serverTime":"2026-12-10T17:18:12Z","changed":1,"items":[{"id":2,"name":"Dr Test","status":"busy","statusUpdatedAt":"..."}]}` |
| GET | `/doctors/:id` | – | One doctor | – | `{"id":1,"name":"Dr. Mona Hassan",...,"status":"available"}` |
| GET | `/doctors/:id/offers/:serviceId` | – | Integration endpoint for M2 | – | `{"offers":true,"doctor":{...},"service":{"id":2,"price":2500,"durationMinutes":60,...}}` |
| POST | `/doctors` | admin | Create doctor | `{"name":"Dr Test","specialty":"Dentistry","experienceYears":3,"serviceIds":[2],"availableDays":["Sun"],"workingHours":{"start":"09:00","end":"12:00"}}` | `201 {"id":4,...,"status":"offline"}` |
| PATCH | `/doctors/:id` | admin | Update fields | `{"experienceYears":10}` | updated doctor |
| PATCH | `/doctors/:id/status` | admin / own doctor | Change live status | `{"status":"busy"}` | updated doctor |
| DELETE | `/doctors/:id` | admin | Delete doctor | – | `{"message":"Doctor 4 deleted"}` |
| GET | `/health` | – | Health check | – | `{"service":"doctors-service","status":"ok"}` |

### medical-services-service

| Method | Path | Auth | Purpose | Request example | Response example |
|---|---|---|---|---|---|
| GET | `/medical-services?category=Dental&all=true` | – | List (active only unless `all=true`) | – | `[{"id":1,"name":"Teeth Cleaning","price":600,...}]` |
| GET | `/medical-services/categories` | – | Distinct categories | – | `["Cardiology","Dental"]` |
| GET | `/medical-services/:id` | – | One service | – | `{"id":1,"name":"Teeth Cleaning",...}` |
| POST | `/medical-services` | admin | Create | `{"name":"Filling","category":"Dental","price":800,"durationMinutes":40}` | `201 {"id":5,...,"active":true}` |
| PATCH | `/medical-services/:id` | admin | Update or hide | `{"active":false}` | updated service |
| DELETE | `/medical-services/:id` | admin | Delete | – | `{"message":"Medical service 5 deleted"}` |
| GET | `/health` | – | Health check | – | `{"service":"medical-services-service","status":"ok"}` |

**Errors:** `400` validation (ValidationPipe / ParseIdPipe), `401` no or invalid token, `403` wrong role, `404` not found, `503` the other service is down.

## 4. Database schemas

**doctors_db.doctors**

| Field | Type | Notes |
|---|---|---|
| id | number | unique index, from `counters` |
| name, specialty, bio, photoUrl | string | index on specialty |
| experienceYears | number | |
| serviceIds | number[] | IDs in medical_services_db |
| availableDays | string[] | Sat … Fri |
| workingHours | { start, end } | "HH:mm" |
| status | "available" \| "busy" \| "offline" | used by the live board |
| statusUpdatedAt, createdAt | ISO string | `since` filter uses statusUpdatedAt |

**doctors_db.counters**: `{ _id: "doctors", value }`

**medical_services_db.services**

| Field | Type |
|---|---|
| id | number (unique) |
| name, category, description, imageUrl | string (index on category) |
| price | number (EGP) |
| durationMinutes | number |
| active | boolean |
| createdAt | ISO string |

**medical_services_db.counters**: `{ _id: "services", value }`

## 5. Real-time feature — HTTP short polling

- **Feature:** "Who is available right now" board (`/doctors/live`).
- **Why short polling:** status changes only a few times an hour, so a 5-second delay is fine. It is plain stateless HTTP, so it runs on Vercel Functions, which cannot keep a connection open (that would be needed for WebSockets, SSE or long polling). No new infrastructure is needed.
- **Event flow:**
  1. The page loads and calls `GET /doctors/status`, which returns every doctor plus `serverTime`.
  2. Every 5 s it calls `GET /doctors/status?since=<last serverTime>`, which returns only the doctors whose `statusUpdatedAt` is newer.
  3. An admin (or the doctor) calls `PATCH /doctors/:id/status`. The service updates `status` and `statusUpdatedAt`.
  4. On the next poll the changed doctor comes back, and the UI updates and highlights the row.
- **How to test:** open `/doctors/live` and `/admin/catalog` in two tabs, then click **busy** on a doctor. The live tab changes within 5 s. The poll counter and the network tab show one request every 5 s.

## 6. Next.js pages

| Page | Method | Reason |
|---|---|---|
| `/services` | **SSG** (`dynamic = 'force-static'`, `cache: 'force-cache'`) | The catalogue rarely changes, so it is built once and served as a static file. |
| `/doctors` | **ISR** (`revalidate = 60`) | Static speed, but a new doctor appears within 60 s without a redeploy. |
| `/doctors/[id]` | **SSR** (`dynamic = 'force-dynamic'`, `cache: 'no-store'`) | The profile shows the current status and the services offered right now, so it must never be stale. |
| `/admin/catalog` | **CSR** (`'use client'`) | A private, interactive dashboard that needs the JWT from localStorage and should never be cached. |
| `/doctors/live` | **CSR** + short polling | Polling runs in the browser. |

`next build` output confirms it: `○ /services`, `○ /doctors 1m`, `ƒ /doctors/[id]`.

## 7. NestJS building blocks

| Block | Where (both services unless noted) |
|---|---|
| Controller | `doctors/doctors.controller.ts`, `medical-services/medical-services.controller.ts`, `health.controller.ts` |
| Service | `doctors/doctors.service.ts`, `medical-services/medical-services.service.ts`, `database.ts` (DatabaseService) |
| Module | `app.module.ts`, `doctors/doctors.module.ts`, `medical-services/medical-services.module.ts` |
| Pipes | Global `ValidationPipe` in `main.ts`; custom `common/pipes/parse-id.pipe.ts`; built-in `ParseBoolPipe` for `?all=` in the medical-services controller |
| Interceptor | `common/interceptors/logging.interceptor.ts` (logs the time and sets `X-Response-Time`), used with `@UseInterceptors` on both controllers |
| DTO | `doctors/dto/create-doctor.dto.ts`, `update-doctor.dto.ts`, `update-status.dto.ts`; `medical-services/dto/create-medical-service.dto.ts`, `update-medical-service.dto.ts` |
| Guard | `common/guards/jwt-auth.guard.ts` (verifies the Bearer JWT), `common/guards/roles.guard.ts` plus `common/decorators/roles.decorator.ts` (`@Roles('admin')`) |

## 8. Integration with teammates' services

- **Auth Service (M3 / shared):** my guards verify the JWT that the Auth Service issues (same `JWT_SECRET`) and read `role` and `doctorId` from it.
- **Booking (M2, appointments-service):** before saving an appointment it calls `GET /doctors/:id/offers/:serviceId`. It gets back whether the doctor offers the service, plus the doctor's days, hours and status and the service's price and duration.
- **Payments (M3):** the price comes from medical-services-service, through M2.
- **Inside M1:** doctors-service → medical-services-service (`MEDICAL_SERVICES_URL`) to validate `serviceIds` and to read service details.

## 9. Deployment

| App | Platform | URL |
|---|---|---|
| doctors-service | Vercel (NestJS preset, Node 24) | `https://<...>.vercel.app` |
| medical-services-service | Vercel | `https://<...>.vercel.app` |
| API Gateway | Vercel | `https://<...>.vercel.app` |
| Frontend | Vercel (Next.js) | `https://<...>.vercel.app` |

**Environment variable names**
- doctors-service: `PORT`, `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET`, `MEDICAL_SERVICES_URL`
- medical-services-service: `PORT`, `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET`
- gateway (my part): `DOCTORS_SERVICE_URL`, `MEDICAL_SERVICES_URL`, `FRONTEND_ORIGIN`
- frontend: `NEXT_PUBLIC_API_URL`

## 10. Run and test locally

See `README.md`: `npm install` in each folder, copy `.env.example` → `.env`, start medical-services → doctors → gateway → frontend, then `node scripts/make-dev-token.mjs admin`.

**Screenshots to add:**
- [ ] `/health` with every service up
- [ ] `/services` (SSG) and `/doctors` (ISR)
- [ ] `/doctors/1` (SSR)
- [ ] `/admin/catalog` creating a doctor
- [ ] `/doctors/live` before and after a status change, with the network tab showing the polls
- [ ] A 401/403/400 response (guard and pipe working)
- [ ] Atlas showing the `doctors_db` and `medical_services_db` databases
