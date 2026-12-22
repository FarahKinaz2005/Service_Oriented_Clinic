# CS425 Team Project: M6 Documentation (Pharmacy)

**Student:** Julia Maher · **ID:** 245415
**Project:** CS425 Clinic  **GitHub:** https://github.com/FarahKinaz2005/Service_Oriented_Clinic

## 1. Overview
- **products-service** (port 4601, `products_db`): the list of medicines and their prices. Admin can add products.
- **orders-service** (port 4602, `orders_db`): creates orders, follows their status and pushes live updates.

## 2. Architecture
```mermaid
flowchart LR
  F[Next.js] --> G[API Gateway]
  F <-- WebSocket /orders --> O[orders-service]
  G --> P[products-service] --> PD[(products_db)]
  G --> O --> OD[(orders_db)]
  O -- price --> P
  O -- support ticket --> S[M5 support-tickets-service]
  O -. events, when M4 exists .-> N[M4 notifications]
```

## 3. API endpoints
| Method and path | Purpose | Request | Response |
|---|---|---|---|
| GET /products | List products | none | `[{"id":1,"name":"Paracetamol 500mg","price":35}]` |
| GET /products/:id | One product | none | `{"id":1,"name":"Paracetamol 500mg","price":35}` |
| POST /products (admin) | Add product | `{"name":"Zinc","price":60}` | `{"id":4,"name":"Zinc","price":60}` |
| POST /orders (patient) | New order | `{"productId":1,"quantity":1,"address":"12 Nile St"}` | order, status `pending_payment` |
| GET /orders | My orders (admin: all) | none | `[order]` |
| GET /orders/:id | One order | none | order |
| POST /orders/:id/demo-pay (patient) | Temporary demo payment | none | order, status `preparing` |
| POST /orders/:id/support (patient) | Open a support ticket | none | ticket |
| PATCH /orders/:id/status (admin) | Next delivery step | `{"status":"out_for_delivery"}` | order |
| POST /webhooks/payment/:id (internal secret, not on gateway) | Payment confirmed | none | order |

Both services also have GET /health.

## 4. Database schemas
- `products_db.products`: id, name, price
- `orders_db.orders`: id, patientId, productName, quantity, total, address, status, createdAt
- `counters` (both): _id, n (used to number records)

## 5. Real-time feature: WebSockets
**Why:** the server must push a status change to the patient immediately, without refreshing.
**Flow:** the page connects to namespace `/orders` with the token, sends `join {orderId}`, the server checks the owner and adds the socket to room `order:<id>`. Each status change emits `order:updated` to that room.
**Test:** open the tracking page as patient, change the status as admin in a private window, and watch the first page update.

## 6. Pages
| Page | Method | Reason |
|---|---|---|
| /orders/[id]/track | CSR | Live data and a WebSocket in the browser |
| /orders | SSR | Private data, fresh on every request |
| /pharmacy/about | SSG | Fixed text |
| /pharmacy | ISR (60 s) | Products change rarely |

## 7. NestJS components
| Component | File |
|---|---|
| Controller | products.controller.ts, orders.controller.ts |
| Service | products.service.ts, orders.service.ts |
| Module | app.module.ts (each service) |
| Pipes | ValidationPipe in main.ts, ParseIntPipe in both controllers |
| Interceptor | common/interceptors/logging.interceptor.ts |
| DTO | CreateProductDto, CreateOrderDto, StatusDto (in the controllers) |
| Guard | common/guards/jwt-auth.guard.ts, roles.guard.ts |

## 8. Integration
**M5 support:** "Report a problem" on the tracking page calls `POST /orders/:id/support`. orders-service sends `POST /tickets` (category Pharmacy) to M5 with the patient's token.
Not finished yet: M3 payment for pharmacy orders (a demo button is used), and M4 notifications (events are sent once `NOTIFICATIONS_SERVICE_URL` is set).

## 9. Deployment
| Part | Platform | URL |
|---|---|---|
| products-service | Vercel | TODO |
| orders-service | Render (WebSockets need a running server) | TODO |
| Gateway | Vercel | TODO |
| Frontend | Vercel | TODO |

Variables: MONGODB_URI, MONGODB_DB_NAME, JWT_SECRET, INTERNAL_SECRET, PRODUCTS_SERVICE_URL, SUPPORT_SERVICE_URL, NOTIFICATIONS_SERVICE_URL, ORDERS_SERVICE_URL, NEXT_PUBLIC_API_URL, NEXT_PUBLIC_ORDERS_WS_URL.

## 10. Run and test
Run `npm install` and `npm run start:dev` in auth, products, orders, support-tickets and gateway, then `npm run dev` in frontend. Order on /pharmacy, click Pay (demo), then deliver as admin.

Screenshots:
![Pharmacy](screenshots/m3/m6-pharmacy.png)
![My orders](screenshots/m3/m6-orders.png)
![About](screenshots/m3/m6-about.png)
![Tracking](screenshots/m3/m6-tracking.png)
![Support ticket](screenshots/m3/m6-support.png)
