# Progress

Running record of what's done, what's next and what's outstanding. Updated at the end of every phase.

Last updated: 2026-12-08 (end of Phase 9: all phases done)

## Phase overview

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Project setup, architecture, database design | ✅ Done |
| 2 | Authentication and user management | ✅ Done |
| 3 | Customer-facing application | ✅ Done |
| 4 | Restaurant / vendor dashboard | ✅ Done |
| 5 | Rider application | ✅ Done |
| 6 | Administrator dashboard | ✅ Done |
| 7 | Order processing and real-time tracking | ✅ Done |
| 8 | Payment integration (Paystack) | ✅ Done (brought forward so orders can be tested end to end) |
| 9 | Testing, security and deployment preparation | ✅ Done |

## Completed

### Phase 9: security, testing and deployment
- **Password reset by email:** "Forgot password?" on the login page. Tokens are random, stored only as a SHA-256 hash, expire in 30 minutes and work once; using one signs the person out everywhere. The response is the same whether or not the email exists. Emails go through Resend in production (`MAIL_MODE=resend`); in development they are printed in the API console (`MAIL_MODE=log`, refused in production). Migration `password_reset`.
- **Security pass:** dependency audit (frontend clean; `ws` pinned to a patched version; remaining backend advisories are in the Prisma CLI and nodemon, documented as accepted), oversized request bodies now get 413 instead of 500, refresh cookie SameSite is configurable (`COOKIE_SAMESITE`) and always `Secure` in production, reviewed headers/CORS/rate limits.
- **Faster web app:** every page except home and login is loaded on demand; the map is its own chunk. Main bundle down to 452 KB.
- **Deployment:** `docker-compose.yml` (PostgreSQL, API, nginx web with security headers and CSP), Dockerfiles, `.env.docker.example`, and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) covering Docker and Render, the environment checklist, Paystack webhook setup, uploads, scaling and backups.
- Tests: new password-reset test. 50 of 50 pass.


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

### Phase 2: authentication and user management
- Sign-up for customers, restaurants (two-step: owner details, then restaurant details with location and cuisines; starts `PENDING`) and riders (vehicle type and plate; starts `PENDING`).
- Login with a generic error for wrong email or password, timing-safe for unknown emails; suspended accounts refused.
- Sessions: 15-minute JWT access token kept in memory only, plus a 30-day refresh token in an httpOnly cookie. Only a hash of it is stored, it rotates on every use, and a late replay of an old token revokes all sessions. The app restores the session on reload and retries once after an expired token.
- `requireAuth`, `optionalAuth` and `requireRole` middleware. Role and status are re-read on every request, so suspensions apply immediately.
- Socket.IO requires a valid token and joins each user to their personal and role rooms.
- Account page: edit profile, change password (signs out other devices), manage addresses (city/area pickers plus "use my exact location", default address handling) and read notifications.
- Navbar shows Sign in / Sign up or a user menu. Routes are gated by sign-in and role, and each role lands on its own page after sign-in. Vendor, rider and admin pages show live approval status until their dashboards arrive.
- `GET /locations` lists supported Lagos and Abuja areas with coordinates.
- Tests: 14 auth integration tests (real HTTP and Socket.IO against PostgreSQL) plus 3 pricing tests, all 17 passing (`npm test`).

Verified in a browser: validation errors on an empty form; customer sign-up → account; address added with GPS; session kept after a reload; a customer opening `/admin` is redirected; sign-out; `/account` redirects to login with `?next=`; wrong password shows an error; vendor sign-in; two-step restaurant sign-up lands on the pending page. No console errors.

### Phase 3: customer application
- Discovery: server-side search across restaurant names, cuisines and dishes; filters for category, open now, rating 4+ and price; sort by rating, speed or name; city switch remembered; filters kept in the URL.
- Opening hours in Lagos time, including hours past midnight and 24-hour kitchens. Cards and pages show "Open now" or when the restaurant next opens. Closed restaurants can be browsed but not ordered from.
- Restaurant page: cover, rating, prep time, minimum order, hours, phone, recent reviews, menu sections with jump links and menu search, sold-out items. A product dialog takes quantity and special requests.
- Server-side cart: one restaurant at a time with a "Start a new cart?" prompt, quantity stepper, per-item requests, sold-out detection, minimum-order warnings, a floating cart bar and a cart badge in the navbar.
- Checkout: choose or add an address, choose card or bank transfer, add a note for the kitchen, apply a promo code (live validation: expiry, minimum, per-user and total limits, restaurant-only codes). Delivery and service fees and the total come from the server, with an ETA. Checkout is blocked with a clear reason when the restaurant is closed, the address is too far, items are sold out or the order is below the minimum.
- Orders: active and past lists with pagination, an order page with a progress tracker built from the real status history, items with requests, the price breakdown, delivery details, cancel with reason (before the restaurant accepts), "Order again" (skips unavailable items and flags price changes) and star ratings for food and rider after delivery.
- Notifications: placing or cancelling an order creates a notification. It is pushed live over Socket.IO as a toast and updates the bell's unread count.
- Data: migration `late_night_hours` gives Wrap District 24-hour hours and The Suya Lab 12:00–03:00, so ordering can be tested at any time of day.
- Tests: 7 new integration tests for catalog, cart, quote, checkout snapshots, promo reservation and release, cancel rules, reorder, reviews and access control. 24 of 24 pass.

Verified in a browser: category and open-now filters, dish search, adding while signed out sends you to sign-in and back, cart conflict prompt, cart → checkout with WELCOME10 → order placed (live toast and bell count) → cancel → order again → past orders list. No console errors.

**Payment note:** orders stay in "Awaiting payment" until Phase 8 adds Paystack (and its test mode). Nothing marks an order paid without a verified payment.

### Phase 4: restaurant dashboard
- Dashboard at `/vendor` with Overview, Orders, Menu, Restaurant and Sales & reports. Restaurants awaiting approval can set everything up and see a banner explaining they aren't listed yet.
- Orders: Incoming / In progress / History tabs with live counts. New paid orders arrive over Socket.IO with a chime and a toast. Accept, reject (reason required, with quick-pick reasons), start preparing, ready for pickup. Every change goes through the shared order state machine (`orderFlow.transition`), which records history, notifies the customer and, on reject, releases the promo and opens a refund request. Vendors see the customer's first name only, never their address.
- Menu: sections (add, rename, reorder, delete; dishes move to "More"), dishes with photo upload, price, section, category and an availability switch, search, and soft delete that also clears the dish from carts.
- Restaurant: pause/resume orders, cover and logo upload, profile and address (with GPS pin), cuisines, prep time, minimum order, and a weekly hours editor with "Copy to all", overnight and 24-hour support.
- Reports: 7/30/90-day sales, earnings after commission, delivered and cancelled counts, average order, daily and 12-month column charts (each with a table view) and best sellers. Built from real delivered orders only.
- Uploads: images are checked by their file bytes (JPG/PNG/WebP, 3 MB max), given random names and served from `/uploads`. Production should keep them on a persistent disk or move them to object storage (see docs/DEPLOYMENT.md).
- Tests: 7 new integration tests for vendor access, menu CRUD, uploads, order actions and reports. 31 of 31 pass.

Verified in a browser as Ofada Junction: add a dish with a photo, toggle availability, delete it; pause and resume orders; save hours and details; reports charts and tooltips; orders tabs. No console errors.

### Phase 8: payments (done before 5–7)
- Provider interface (`backend/src/payments`) with two implementations: **Paystack** (initialize, verify, refund, webhook signature) and a **TEST gateway** for development. The mode comes from `PAYMENT_MODE`; test mode is refused in production.
- Checkout now goes straight to payment. The test gateway is a clearly labelled page where you approve, decline or abandon; the server then verifies the result exactly as it does for Paystack. Paystack returns customers to `/checkout/callback`, which shows what the server verified (and keeps checking for slow bank transfers).
- Orders become PAID only after server-side verification with matching amount, currency and reference. The webhook needs a valid HMAC-SHA512 signature and is re-verified through Paystack's API. All paths are idempotent, so webhook + callback + sweeper can't double-count.
- Failed payments: order shows "Payment failed" with "Try again" (new reference). Unpaid orders are cancelled after 30 minutes by a 5-minute sweeper, which first re-checks the provider in case a webhook was missed.
- Refunds: cancelling or rejecting a paid order, or a payment that lands after cancellation, refunds automatically through the provider. Ledger entries: `CUSTOMER_PAYMENT` on payment, `CUSTOMER_REFUND` on refund. Customers get notifications for both.
- Data: new table `test_gateway_charges` (migration `payments`), used only in test mode.
- Tests: 8 new payment tests (initialize and reuse, ownership, decline then retry, idempotent verify, amount mismatch, refund on reject, paid-after-cancel, sweeper, webhook signature). 39 of 39 pass.

Verified in a browser: Ada places an order at Wrap District → test checkout → decline → "Try again" → approve → "Payment confirmed" → Wrap District sees it in Incoming, accepts → Ada's order page updates live to "Accepted". No console errors.

### Phases 5 and 7: rider app, dispatch and live tracking
- Rider app at `/rider`: go online/offline (needs location; approved riders only), live delivery requests with a sound and a 60-second countdown, accept or decline, current delivery with map, pickup and drop-off details, call buttons, "picked up" → "start trip" → handover code → delivered, and "I can't make this delivery" before pickup. Past deliveries and an earnings page (7/30/90 days, daily chart, payouts, rating).
- While online, the app reports the phone's GPS every ~10 seconds. During a delivery the position is stored as a route and pushed live to the customer.
- Dispatch: when food is ready, offers go to the 3 nearest free, approved, recently-seen riders within 10 km; first to accept wins (guarded in one transaction). A loop every 20 s expires offers and re-offers; riders who declined aren't asked again; quiet riders go offline after 15 minutes.
- Customer order page: live map (OpenStreetMap via Leaflet) with restaurant, home, rider and route, updating over Socket.IO; handover code shown once a rider is on the way. Location is only shared while the delivery is active, and only with people on the order (checked when joining the socket room).
- Delivery completion needs the customer's code (5 wrong tries lock it for 10 minutes) and writes the ledger: platform commission, vendor earning, rider earning.
- Privacy: riders see the customer's first name only until they accept; full name and phone only while the job is theirs.
- **Development only:** a clearly labelled "Test location" panel on the rider home lets you place the rider in a Lagos/Abuja area or step toward the next stop, for testing on a computer whose GPS isn't in Lagos. It uses the normal location endpoint and doesn't exist in production builds.
- Tests: 4 new rider/dispatch tests (approval and location rules, full delivery with first-accept-wins, wrong code, ledger and earnings, tracking privacy, decline and hand-back, offer expiry). 43 of 43 pass.

Verified in a browser with three accounts at once: Musa goes online (browser GPS) → Ada orders and pays → Wrap District accepts, prepares, marks ready → Musa gets the request, accepts, picks up, starts the trip and moves → Ada's map shows him moving → Musa enters Ada's code → delivered, earnings updated. No console errors. (Map tiles can't load in the build sandbox; they load normally on your machine.)

### Phase 6: admin dashboard
- `/admin` with Overview (live numbers, "needs your attention" list, 14-day chart, latest orders), Orders (filters, search, full detail with timeline, payments, refunds; cancel with automatic refund), Restaurants and Riders (approve, reject or suspend with a reason the owner sees), Users (search, suspend/reactivate; suspension signs the person out everywhere), Categories, Promotions (create codes, switch on/off, usage shown), Fees (versioned, with a live "Try it" calculator), Payments and Refunds (retry failed refunds), Revenue reports (GMV, commission, service fees, delivery margin, rider payouts, refunds; top restaurants), Complaints (review, reply, resolve) and an Activity log.
- Customers (and vendors/riders) can **Report a problem** on an order; the admin's reply arrives as a notification.
- Every admin action is recorded in a new `audit_logs` table (migration `admin_audit_log`).
- Tests: 6 new admin tests (access, approvals with notifications and audit, suspension ends sessions, categories/promotions/versioned fees, complaints, reports). 49 of 49 pass.

Verified in a browser: Ada reports a missing item → admin sees it in Complaints, replies and resolves → Ada gets the reply as a notification; all 12 admin pages load with no console errors; order detail shows the full delivery timeline and payment.

## Next up
All 9 phases are done. Suggested before launch: run one real Paystack payment and refund with live keys, set up the Resend sending domain, pick hosting (see docs/DEPLOYMENT.md), and replace the sample images.

## Outstanding issues / notes
- **Sample images:** seed data hot-links Unsplash photos. The build sandbox can't reach Unsplash, so they were not visually verified here; the UI falls back to a branded placeholder if one fails. Restaurants can upload their own images from their dashboard.
- **Rate limits** are stored in memory per server. With more than one API instance they should move to Redis (see docs/DEPLOYMENT.md → Scaling).
- **Distance** uses straight-line (Haversine) km. A routing API can replace it later behind `utils/geo.js`.
- **Maps:** plan is Leaflet + OpenStreetMap tiles (no key). Production use of OSM tiles has usage limits; a commercial tile provider may be needed at scale.
- **Paystack:** works with your keys (see README → Payments). Not yet exercised against the live Paystack API from here, because the build sandbox has no Paystack keys; the test gateway covers the same flow. Webhooks need a public URL (tunnel locally).
- **npm audit:** frontend clean. Backend advisories remain only in the Prisma 6 CLI (fixed by the Prisma 7 major upgrade, planned separately) and nodemon (dev only). See docs/DEPLOYMENT.md → Security notes.
- **Brand name** "Chopwise" is a working name and easy to change.
