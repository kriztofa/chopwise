# Progress

Running record of what's done, what's next and what's outstanding. Updated at the end of every phase.

Last updated: 2026-12-07 (end of Phase 1)

## Phase overview

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Project setup, architecture, database design | ✅ Done |
| 2 | Authentication and user management | ⏳ Next |
| 3 | Customer-facing application | Not started |
| 4 | Restaurant / vendor dashboard | Not started |
| 5 | Rider application | Not started |
| 6 | Administrator dashboard | Not started |
| 7 | Order processing and real-time tracking | Not started |
| 8 | Payment integration (Paystack) | Not started |
| 9 | Testing, security and deployment preparation | Not started |

## Completed

### Phase 1: setup, architecture, database
- Monorepo with `backend/` (Express 5, Prisma 6, PostgreSQL) and `frontend/` (React 19, Vite, Tailwind 4); root `npm run dev` starts both.
- Architecture, database and API docs in `docs/`.
- Prisma schema with 27 tables covering every entity in the brief, plus carts, opening hours, menu sections, order status history, refunds, delivery offers, GPS breadcrumbs, complaints, refresh tokens and fee config.
- Initial migration with 24 hand-written CHECK constraints (money non-negative, order total math, line total math, ratings 1–5, promo rules, coordinates), partial unique indexes (one default address, one successful payment per order, one active fee config) and trigram search indexes.
- Order snapshots: item name and price, restaurant name, delivery address and every fee are frozen on the order.
- Shared pricing service (delivery fee by distance, service fee with cap, commission, rider share, promo discounts) with unit tests (3 passing).
- Seed script: 9 restaurants in Lagos and Abuja (1 pending approval), 52 menu items, 6 customers with addresses, 5 riders (1 pending), 4 promo codes, 90 past orders with full status timelines, TEST-provider payments, refunds for cancelled orders, ledger rows, 42 reviews, a complaint and a saved cart.
- API foundation: zod-validated env (refuses `PAYMENT_MODE=test` in production), helmet, CORS allow-list, rate limiting, JSON error format, 404 handler, Prisma error mapping, graceful shutdown, Socket.IO server with room plan.
- Endpoints: `GET /health`, `GET /categories`, `GET /restaurants`.
- Design system: colour/type tokens, Button, Input, Card, Badge, Skeleton, Spinner, EmptyState, ErrorState, SmartImage (image fallback), Rating; live at `/design`.
- Home page wired to the live API: hero search, city switch (Lagos/Abuja), category rail, restaurant grid with loading, error and empty states; responsive on mobile and desktop.

Verified: migration applies cleanly, seed passes every DB constraint, API endpoints return data / 422 / 404 as expected, the web app renders against the live API with no console errors at 1366px and 390px.

## Next up (Phase 2)
- Register/login for customer, vendor and rider; bcrypt hashing; access + rotating refresh tokens.
- `requireAuth` and `requireRole` middleware; suspended accounts blocked.
- Socket.IO JWT handshake.
- Profile and address management API + pages; auth-aware navbar.
- Integration tests for auth flows.

## Outstanding issues / notes
- **Sample images:** seed data hot-links Unsplash photos. The build sandbox can't reach Unsplash, so they were not visually verified here; the UI falls back to a branded placeholder if one fails. Restaurants will upload their own images in Phase 4.
- **Search** on the home page is client-side over the API result for now; server-side search and filters arrive in Phase 3.
- **Distance** uses straight-line (Haversine) km. A routing API can replace it later behind `utils/geo.js`.
- **Maps:** plan is Leaflet + OpenStreetMap tiles (no key). Production use of OSM tiles has usage limits; a commercial tile provider may be needed at scale.
- **Paystack:** needs your test keys (`sk_test_...`) in Phase 8; until then the TEST provider is used, and it is blocked in production.
- **npm audit** reports a few dependency advisories (6 backend, 3 frontend); review and update in Phase 9.
- **Brand name** "Chopwise" is a working name and easy to change.
