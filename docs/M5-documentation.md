# CS425 Team Project — M5 Documentation (Support & Quiz)

| Student | ID | Project | GitHub |
|---|---|---|---|
| Shahd Ehab | `<your ID>` | CS425 Clinic (M5: Support & Quiz) | FarahKinaz2005/Service_Oriented_Clinic |

## 1. Overview of my microservices

I own the clinic's support and health quiz: two NestJS microservices, each with its own MongoDB database on Atlas. I also added the M5 routes to the API Gateway and five pages to the shared Next.js app.

| Service | Database | Purpose |
|---|---|---|
| support-tickets-service | `support_db` | Patients open support tickets and chat with the clinic. An admin replies. It also serves the FAQ. |
| health-quiz-service | `quiz_db` | A short health quiz. It scores the answers, picks the strongest category (Dental, Cardiology or Dermatology) and recommends services and doctors from M1's catalog. |

health-quiz-service stores no prices or doctor data. It asks M1 over HTTP when a quiz is submitted and saves a snapshot of the recommendations with the result.

## 2. Architecture diagram

```
                Browser (Next.js pages)
                         │
                         ▼
                 API Gateway (:4000)
        /tickets, /faq          /quiz
              │                    │
              ▼                    ▼
 support-tickets-service   health-quiz-service ──HTTP──► medical-services-service (M1)
        (:4501)                 (:4502)       ──HTTP──► doctors-service (M1)
           │                       │
       support_db               quiz_db
   (tickets, faq, counters)  (questions, results, counters)

 Both services verify JWTs from the shared Auth Service with JWT_SECRET.
```

The browser reaches my services only through the gateway. health-quiz-service calls M1's two services directly to build recommendations.

## 3. API endpoints

The browser calls every endpoint through the API Gateway, using the same paths. Protected routes need `Authorization: Bearer <token>`.

### support-tickets-service

| Method | Path | Auth | Purpose | Request example | Response example |
|---|---|---|---|---|---|
| GET | `/faq` | Public | FAQ list (used by the SSG page) | – | `[{"id":1,"category":"Booking","question":"How do I book…","answer":"…"}]` |
| POST | `/tickets` | patient | Open a ticket with the first message | `{"subject":"Refund","category":"Payments","message":"When do I get my money back?"}` | `201 {"id":1,"status":"open","messages":[{"id":1,"from":"patient",…}],…}` |
| GET | `/tickets?status=open` | patient, admin | Patient: own tickets. Admin: every ticket | – | `[{"id":1,"subject":"Refund","status":"open",…}]` |
| GET | `/tickets/:id` | owner, admin | One ticket with all messages | – | `{"id":1,…,"messages":[…],"lastMessageId":1}` |
| GET | `/tickets/:id/wait?after=1&status=open` | owner, admin | **Long polling.** Held open until a newer message or a status change, or 25 s | – | `{"changed":true,"status":"answered","messages":[{"id":2,"from":"admin",…}]}` or `{"changed":false,…}` |
| POST | `/tickets/:id/messages` | owner, admin | Add a message. Admin reply → `answered`, patient follow-up → `open` | `{"text":"Within 5 working days."}` | Updated ticket |
| PATCH | `/tickets/:id/status` | admin (any), owner (close only) | Change status | `{"status":"closed"}` | Updated ticket |
| GET | `/health` | Public | Health check | – | `{"service":"support-tickets-service","status":"ok"}` |

### health-quiz-service

| Method | Path | Auth | Purpose | Request example | Response example |
|---|---|---|---|---|---|
| GET | `/quiz/questions?all=true` | Public | Active questions (all with `all=true`) | – | `[{"id":1,"text":"What is bothering you most…","options":[{"label":"Tooth pain…","category":"Dental","points":3},…]}]` |
| GET | `/quiz/questions/:id` | Public | One question | – | `{"id":1,…}` |
| POST | `/quiz/submit` | Public | Score answers and get recommendations from M1 | `{"answers":[{"questionId":1,"optionIndex":0},{"questionId":3,"optionIndex":0}]}` | `201 {"id":"7f3c…","topCategory":"Dental","scores":{"Dental":6},"recommendedServices":[…],"recommendedDoctors":[…]}` |
| GET | `/quiz/results/:id` | Public | One result (UUID) | – | Same as above |
| POST | `/quiz/questions` | admin | Add a question | `{"text":"Any chest tightness at night?","options":[{"label":"Yes","category":"Cardiology","points":2},{"label":"No","category":"General","points":0}]}` | `201 {"id":6,…}` |
| PATCH | `/quiz/questions/:id` | admin | Edit or hide a question | `{"active":false}` | Updated question |
| DELETE | `/quiz/questions/:id` | admin | Delete a question | – | `{"message":"Question 6 deleted"}` |
| GET | `/health` | Public | Health check | – | `{"service":"health-quiz-service","status":"ok"}` |

Error codes: 400 validation failed (ValidationPipe, ParseIdPipe, ParseIntPipe or ParseUUIDPipe), 401 missing or invalid token, 403 wrong role or someone else's ticket, 404 not found, 409 two writes collided on the same ticket (retry).

## 4. Database schemas

Each service owns one database on the same Atlas cluster, with a `counters` collection that generates numeric IDs (same pattern as M1).

### support_db.tickets

| Field | Type | Notes |
|---|---|---|
| id | number | Unique index; from `counters` |
| patientId | number | `sub` from the patient's JWT; indexed with `lastMessageAt` |
| patientName | string | From the JWT |
| subject | string | |
| category | string | Booking, Payments, Pharmacy, Technical, Other |
| status | `"open"` \| `"answered"` \| `"closed"` | Indexed |
| messages | `{ id, from, authorName, text, createdAt }[]` | `from` is `patient` or `admin`; `id` is 1, 2, 3… inside the ticket |
| lastMessageId | number | Compared by the long-polling endpoint |
| lastMessageAt, updatedAt, createdAt | ISO string | |

### support_db.faq

| Field | Type | Notes |
|---|---|---|
| id | number | Unique index |
| category, question, answer | string | |
| order | number | Display order |

`support_db.counters`: `{ _id: "tickets", value: <last id> }`

### quiz_db.questions

| Field | Type | Notes |
|---|---|---|
| id | number | Unique index; from `counters` |
| text | string | |
| order | number | |
| options | `{ label, category, points }[]` | `category` is Dental, Cardiology, Dermatology or General; 2–6 options |
| active | boolean | Hidden questions are left out of the quiz |
| createdAt | ISO string | |

### quiz_db.results

| Field | Type | Notes |
|---|---|---|
| id | string | Random UUID v4, so results cannot be guessed; unique index |
| answers | `{ questionId, question, answer }[]` | Copied text, so the result still reads correctly if a question changes |
| scores | `{ [category]: number }` | |
| topCategory | string | Highest score; General only if no specialty scored |
| recommendedServices | `{ id, name, category, price, durationMinutes }[]` | Snapshot from M1 |
| recommendedDoctors | `{ id, name, specialty, status }[]` | Snapshot from M1 |
| catalogReachable | boolean | false if M1 did not answer |
| createdAt | ISO string | |

`quiz_db.counters`: `{ _id: "questions", value: <last id> }`

## 5. Real-time feature: HTTP long polling

The ticket page `/support/[ticketId]` always has one request open to `GET /tickets/:id/wait`. The server answers as soon as the admin replies, so the reply appears about 1 second after it is sent.

### Why long polling

- A patient waits for one reply that may come in seconds or hours. Short polling every 5 s would send hundreds of empty requests. Long polling sends one request every 25 s while nothing happens and still feels instant.
- It is plain HTTP through the existing gateway, with no WebSocket server and no extra infrastructure.
- It is stateless: the waiting request re-reads MongoDB every second instead of waiting on an in-memory event. A reply saved by a different server instance (Vercel runs many) is still seen.

### Event flow

1. The page loads the ticket with `GET /tickets/:id` and remembers `lastMessageId` and `status`.
2. It calls `GET /tickets/:id/wait?after=<lastMessageId>&status=<status>`. The service checks the ticket every second.
3. The admin sends a reply with `POST /tickets/:id/messages`. The service appends it atomically (compare-and-set on `lastMessageId`) and sets the status to `answered`.
4. Within a second the waiting request sees `lastMessageId > after` and answers `{ changed: true, messages: [the reply], status: "answered" }`. The page adds the message and highlights it.
5. The page immediately opens the next wait. If nothing happens for 25 s, the service answers `{ changed: false }` and the page asks again.
6. If the request fails, the page waits 3 s before retrying. When the tab closes, the request is aborted and the service stops checking.

### Timeouts

The service holds a request for at most 25 s (`LONG_POLL_TIMEOUT_MS`). The gateway waits 30 s on this route only (8 s elsewhere), so the service always answers first. Both are below the Vercel function limit.

### How to test

1. Make two tokens: `node scripts/make-dev-token.mjs patient` and `node scripts/make-dev-token.mjs admin`.
2. In one browser, save the patient token on `/support`, open a ticket and open its page. The status line shows "Waiting for new messages · long poll #1 open".
3. In a private window, save the admin token on `/support`, open the same ticket and send a reply.
4. The reply appears in the patient's window within about a second, without a reload. In DevTools → Network the `wait` request shows as pending, then completes at the moment the reply arrives, and a new one starts.

## 6. Next.js pages and rendering methods

My pages cover all four rendering methods. The `next build` output confirms them: `○ /faq` (static), `○ /quiz 1m` (ISR), `ƒ /quiz/result/[id]` (dynamic).

| Page | Method | How it is set | Reason |
|---|---|---|---|
| `/faq` | SSG | `dynamic = 'force-static'`, `cache: 'force-cache'` | FAQ answers rarely change and are the same for everyone, so the page is built once and served as a static file. |
| `/quiz` | ISR | `revalidate = 60` | The questions are the same for everyone but an admin can edit them. Static speed, and edits show within 60 s without a redeploy. The answering happens in a client component inside the page. |
| `/quiz/result/[id]` | SSR | `dynamic = 'force-dynamic'`, `cache: 'no-store'` | Each result is personal and only exists after someone submits, so it cannot be built ahead of time. The server sends a finished page, and the link works when shared or opened later. |
| `/support/[ticketId]` | CSR + long polling | `'use client'`, a `while` loop of `/wait` requests | Private (JWT from localStorage) and the long-polling loop runs in the browser. |
| `/support` | CSR | `'use client'` | Private ticket list and new-ticket form; different for every user. |

The SSR result page also shows integration with M1: the recommended services and doctors come from M1's catalog, and each doctor links to M1's `/doctors/[id]` page.

## 7. NestJS building blocks

Both services use all seven building blocks. Paths are relative to each service's `src/` folder; `common/` is the same as M1's.

| Block | support-tickets-service | health-quiz-service |
|---|---|---|
| Controller | `tickets/tickets.controller.ts`, `faq/faq.controller.ts`, `health.controller.ts` | `quiz/quiz.controller.ts`, `health.controller.ts` |
| Service | `tickets/tickets.service.ts`, `faq/faq.service.ts`, `database.ts` (DatabaseService) | `quiz/quiz.service.ts`, `quiz/catalog.client.ts` (M1 client), `database.ts` |
| Module | `app.module.ts`, `database.module.ts` (global), `tickets/tickets.module.ts`, `faq/faq.module.ts` | `app.module.ts`, `quiz/quiz.module.ts` |
| Pipes | Global `ValidationPipe` in `main.ts`; custom `ParseIdPipe` on every `:id`; built-in `ParseIntPipe` for `?after=` | Global `ValidationPipe`; custom `ParseIdPipe`; built-in `ParseUUIDPipe` for result ids and `ParseBoolPipe` for `?all=` |
| Interceptor | `common/interceptors/logging.interceptor.ts`: logs method, path, status and time, and sets `X-Response-Time` | Same file |
| DTO | `tickets/dto/create-ticket.dto.ts`, `add-message.dto.ts`, `update-ticket-status.dto.ts` | `quiz/dto/create-question.dto.ts`, `update-question.dto.ts`, `submit-quiz.dto.ts` (nested `AnswerDto`, `QuizOptionDto`) |
| Guard | `JwtAuthGuard` + `RolesGuard` with `@Roles()` on the whole tickets controller; the service also checks ticket ownership | Same guards on POST, PATCH and DELETE of questions |

## 8. Integration with teammates' services

| With | Direction | How |
|---|---|---|
| Catalog — medical-services-service (M1) | M5 → M1 | On `POST /quiz/submit`, health-quiz-service calls `GET /medical-services?category=<topCategory>` (`MEDICAL_SERVICES_URL`) and saves the matching services with their prices. |
| Catalog — doctors-service (M1) | M5 → M1 | It also calls `GET /doctors?specialty=<specialty>` (`DOCTORS_SERVICE_URL`). Dental maps to M1's `Dentistry` specialty. |
| Auth Service (shared) | Auth → my guards | `JwtAuthGuard` verifies tokens with the shared `JWT_SECRET`. Tickets use `sub` as the patient id, `name` as the author name and `role` for access. |
| API Gateway (M2) | Gateway → M5 | `support-quiz.controller.ts` forwards `/tickets`, `/faq` and `/quiz`. The long-polling route gets a 30 s timeout. |

If M1 is unreachable, the quiz still saves the scores with `catalogReachable: false` and the result page says so, instead of failing.

## 9. Deployment

All apps run on Vercel (Hobby plan, Node.js 24.x), one Vercel project per folder of the same GitHub repo. The databases are on MongoDB Atlas (Cluster0, free tier).

| App | Root directory | Preset | URL |
|---|---|---|---|
| support-tickets-service | `backend/support-tickets-service` | NestJS | `<cs425-support>.vercel.app` |
| health-quiz-service | `backend/health-quiz-service` | NestJS | `<cs425-quiz>.vercel.app` |

Environment variable names (values are set in Vercel, never in the repo)

| App | Variables |
|---|---|
| support-tickets-service | `MONGODB_URI`, `MONGODB_DB_NAME` (`support_db`), `JWT_SECRET`, `LONG_POLL_TIMEOUT_MS` (optional, default 25000) |
| health-quiz-service | `MONGODB_URI`, `MONGODB_DB_NAME` (`quiz_db`), `JWT_SECRET`, `MEDICAL_SERVICES_URL`, `DOCTORS_SERVICE_URL` |
| API Gateway (added) | `SUPPORT_SERVICE_URL`, `QUIZ_SERVICE_URL` |

Deploy order: support-tickets-service and health-quiz-service → add their URLs to the gateway and redeploy it → redeploy the frontend so `/faq` and `/quiz` are built with data.

## 10. Run and test locally

Needs Node.js 24 and a MongoDB Atlas connection string. M1's services should also run, for the quiz recommendations.

1. `npm install` in `backend/support-tickets-service` and `backend/health-quiz-service` (plus the four M1 folders).
2. Copy each `.env.example` to `.env` and set `MONGODB_URI`. In the gateway `.env`, set `SUPPORT_SERVICE_URL` and `QUIZ_SERVICE_URL`.
3. Start each app in its own terminal:
   ```
   cd backend\medical-services-service; npm run start:dev   # :4102
   cd backend\doctors-service; npm run start:dev            # :4101
   cd backend\support-tickets-service; npm run start:dev    # :4501
   cd backend\health-quiz-service; npm run start:dev        # :4502
   cd backend\api-gateway; npm run start:dev                # :4000
   cd frontend; npm run dev                                 # :3000
   ```
4. Open `http://localhost:4000/health`. `support-tickets` and `health-quiz` should show `up`.
5. Make tokens: `node scripts/make-dev-token.mjs patient`, `node scripts/make-dev-token.mjs patient 7` (a second patient) and `node scripts/make-dev-token.mjs admin`.
6. Test the real-time feature as in section 5. Test the quiz on `/quiz`; the result page lists M1's services and doctors.

Expected errors (guards and pipes working): `GET /tickets` with no token returns 401; an admin token on `POST /tickets` returns 403; patient 7 opening patient 999's ticket returns 403; `/tickets/abc` returns 400; `?after=x` returns 400; `/quiz/results/123` returns 400; a body with an unknown field returns 400; a message on a closed ticket returns 400.

## Screenshots

(Add: gateway health, `/faq`, `/quiz`, `/quiz/result/[id]`, `/support`, a ticket before and after the admin reply, Atlas showing `support_db` and `quiz_db`, both services on Vercel.)
