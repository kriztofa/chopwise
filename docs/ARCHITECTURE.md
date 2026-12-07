# Chopwise architecture

Chopwise is a food delivery platform with four user roles (customer, vendor, rider, admin) served by
one REST API, one PostgreSQL database and one React web app that has a separate area for each role.

## System overview

```
                ┌──────────────────────────────────────────────────────────┐
                │                React web app (Vite)                      │
                │  /           customer: browse, cart, checkout, tracking  │
                │  /vendor/*   restaurant dashboard                        │
                │  /rider/*    rider app (mobile-first, map)               │
                │  /admin/*    admin console                               │
                └───────────────┬───────────────────────┬──────────────────┘
                     REST (JSON, JWT)          Socket.IO (JWT handshake)
                                │                       │
                ┌───────────────▼───────────────────────▼──────────────────┐
                │                 Express API (Node.js)                     │
                │ routes → validators (zod) → controllers → services        │
                │ middleware: helmet, CORS, rate limit, auth, RBAC, errors  │
                │ services: auth, catalog, cart, pricing, promotions,       │
                │           orders (state machine), dispatch, payments,     │
                │           notifications, reports                          │
                └──────┬──────────────────────┬──────────────────┬─────────┘
                       │ Prisma (parameterised SQL)              │
                ┌──────▼──────┐        ┌──────▼──────┐    ┌──────▼──────────┐
                │ PostgreSQL  │        │  Paystack   │    │ OpenStreetMap   │
                │ (source of  │        │ init/verify │    │ tiles (Leaflet) │
                │  truth)     │        │ + webhooks  │    │ + geocoding     │
                └─────────────┘        └─────────────┘    └─────────────────┘
```

### Key decisions

| Decision | Why |
| --- | --- |
| One API, role-scoped route groups (`/vendor`, `/rider`, `/admin`) | One auth system, one deployment, RBAC enforced by middleware on each group. |
| One React app with role areas | Shared design system and API client; code splitting keeps each area's bundle small. |
| Money as integer kobo | No floating point drift. `total = subtotal + delivery + service − discount` is also a database CHECK. |
| Order rows snapshot names, prices, address and fees | Menu edits never rewrite history. |
| Order status is a server-side state machine | Each transition checks the actor's role and the current state, writes `order_status_history`, and emits a Socket.IO event. The client never sets a status directly. |
| Payments are confirmed only by the backend | Paystack `verify` call plus HMAC-signed webhook; amount and currency must match the order. A `TEST` provider exists for development and is refused in production. |
| Ledger table (`transactions`) | Revenue, commission, vendor and rider earnings are sums over an append-only ledger, not ad-hoc math. |
| Short-lived access JWT + rotating refresh token (hashed in DB) | Logout and suspension take effect quickly; stolen refresh tokens can be revoked. |
| Leaflet + OpenStreetMap | No API key needed for maps in development; a routing/geocoding provider can be swapped in behind a service. |

## Backend layering

```
src/
  server.js          HTTP server + Socket.IO bootstrap, graceful shutdown
  app.js             Express app: security middleware, /api/v1 router, error handler
  config/env.js      zod-validated environment (fails fast on bad config)
  lib/prisma.js      shared Prisma client
  routes/            URL → middleware → controller (no logic)
  validators/        zod schemas for body / query / params
  controllers/       HTTP in/out only: read req, call a service, send JSON
  services/          business logic and DB access (pricing, orders, payments...)
  middleware/        validate, rate limits, auth + RBAC, error handling
  sockets/           Socket.IO server, rooms, auth handshake
  utils/             ApiError, money, geo helpers
prisma/
  schema.prisma      data model
  migrations/        SQL migrations (incl. hand-written CHECK constraints)
  seed.js            realistic development data
test/                node:test unit + integration tests
```

API responses: success is `{ data, meta? }`; failure is `{ error: { code, message, details? } }`.

## Order lifecycle

```
PENDING_PAYMENT ──pay verified──▶ PAID ──vendor accepts──▶ ACCEPTED ──▶ PREPARING ──▶ READY_FOR_PICKUP
      │                            │  └─vendor rejects──▶ REJECTED (auto refund)            │
      │ payment fails/abandoned    │                                                      dispatch offers
      ▼                            └─customer cancels (before ACCEPTED)──▶ CANCELLED (refund) │
PAYMENT_FAILED                                                                               ▼
                         DELIVERED ◀──code confirmed── OUT_FOR_DELIVERY ◀── PICKED_UP ◀── RIDER_ASSIGNED
                                                       (delivery exceptions → admin review, refund or reassign)
```

Every transition: role and ownership check → state check → DB transaction (order, history, delivery, ledger) →
socket events to `order:<id>`, `restaurant:<id>`, `user:<id>` → persisted notification.

## Real-time rooms (Socket.IO)

| Room | Who joins | Events |
| --- | --- | --- |
| `user:<userId>` | every signed-in user | `notification` |
| `order:<orderId>` | customer, vendor, assigned rider, admins | `order:status`, `rider:location` |
| `restaurant:<id>` | vendor staff | `order:new`, `order:cancelled` |
| `rider:<riderId>` | that rider | `delivery:offer`, `delivery:offer_expired` |
| `admin` | admins | `order:status`, `complaint:new` |

## Database relationships

See [DATABASE.md](DATABASE.md) for the full table reference. In short:

```
users 1─1 customers 1─* addresses
users 1─1 restaurants 1─* opening_hours, menu_sections, products, promotions
users 1─1 riders 1─* deliveries, delivery_offers
categories 1─* products (platform-wide discovery categories)
menu_sections 1─* products (a restaurant's own menu grouping)
customers 1─1 carts 1─* cart_items *─1 products
customers 1─* orders *─1 restaurants
orders 1─* order_items (snapshot) *─1 products (nullable)
orders 1─* order_status_history
orders 1─* payments 1─* refunds
orders 1─1 deliveries 1─* delivery_offers, delivery_locations
orders 1─1 reviews ; orders 1─1 promotion_redemptions *─1 promotions
transactions → orders, payments, users, restaurants (ledger)
users 1─* notifications ; users 1─* complaints (raised / resolved)
fee_configs (single active row: delivery, service fee, commission, rider share)
```
