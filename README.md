# CS425 Clinic — M1 (Catalog) starter

Clinic booking system for the CS425 team project. This repo contains **M1's part** plus the shared starters M1 owns:

| Folder | Owner | Counts for grading? |
|---|---|---|
| `backend/doctors-service` | M1 | Yes (microservice 1, `doctors_db`) |
| `backend/medical-services-service` | M1 | Yes (microservice 2, `medical_services_db`) |
| `frontend` (Next.js shell + M1 pages) | M1 shell, everyone adds pages | Shell no, M1 pages yes |
| `backend/api-gateway` | Starter only. M2 owns the team gateway | No |
| `docs/M1-documentation.md` | M1 | Yes (the 10 required sections) |

Same stack and versions as the labs: NestJS 12 (native ESM, `.js` imports, Node 24), native `mongodb` driver on Atlas, Next.js 16.

## Ports

| App | Port |
|---|---|
| Next.js | 3000 |
| API Gateway | 4000 |
| doctors-service | 4101 |
| medical-services-service | 4102 |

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
