# Chopwise REST API

Base URL: `/api/v1` (development: `http://localhost:4000/api/v1`, or through the web app's proxy).

## Conventions

- JSON in and out. Money is integer **kobo** (`450000` = ₦4,500).
- Success: `{ "data": ..., "meta"?: {...} }`.
- Error: `{ "error": { "code": "UNPROCESSABLE|BAD_REQUEST|UNAUTHORIZED|FORBIDDEN|NOT_FOUND|CONFLICT|RATE_LIMITED|...", "message": "...", "details"?: [{ "field", "message" }] } }`.
- Validation errors return **422** with a `details` list of `{ field, message }`.
- Rate limits: 600 requests / 15 min per IP on the API; 20 / 15 min on auth endpoints (Phase 2). Limit headers follow `RateLimit` draft-7.
- Auth: `Authorization: Bearer <accessToken>` (JWT, 15 min). The refresh token is an httpOnly cookie `cw_rt` (path `/api/v1`, 30 days) that rotates on every refresh.

## Phase 1 endpoints

### `GET /health`
Liveness and database check.
```json
{ "status": "ok", "database": "up", "latencyMs": 3, "time": "2026-12-07T22:14:34.992Z" }
```
Returns 503 with `"status": "degraded"` if PostgreSQL is unreachable.

### `GET /categories`
Active platform categories, ordered for display.
```json
{ "data": [{ "id": "uuid", "name": "Rice Dishes", "slug": "rice-dishes", "imageUrl": "https://..." }] }
```

### `GET /restaurants`
Approved restaurants with search and filters. Query: `q` (matches name, cuisine, description or any dish), `city`, `category` (category slug; restaurants with an available dish in it), `minRating` (0–5), `maxPrice` (₦; has a dish at or under it), `openNow=true`, `sort` (`rating` | `fastest` | `name`), `page`, `limit` (≤100).
Restaurants that can take orders right now are listed first.
```json
{ "data": [{ "id": "uuid", "name": "Wrap District", "slug": "wrap-district", "area": "Yaba", "city": "Lagos", "cuisineTags": ["Shawarma"],
  "avgPrepMinutes": 15, "minOrderAmount": 150000, "ratingAvg": 4.3, "ratingCount": 12, "isAcceptingOrders": true,
  "isOpenNow": true, "canOrder": true, "nextOpening": null, "minPrice": 50000, "maxPrice": 380000 }],
  "meta": { "total": 6, "page": 1, "limit": 24, "pages": 1 } }
```
Opening hours are evaluated in Africa/Lagos time and may cross midnight (`12:00–03:00`); `00:00–00:00` means open 24 hours.

### `GET /restaurants/:slug`
Restaurant detail: everything above plus `phone`, `street`, `openingHours[7]`, `menu` (sections, each with `products` incl. sold-out ones flagged `isAvailable: false`; deleted products are hidden) and the 5 latest `reviews`. 404 if not approved.

### `GET /search?q=&city=&category=&minPrice=&maxPrice=`
`{ data: { restaurants: [...], products: [{ id, name, price, imageUrl, restaurant: { name, slug, area, isOpenNow } }] } }`. Prices in ₦.

### `GET /locations`
Supported cities and delivery areas with centre coordinates (used by address and onboarding forms).

## Phase 2: authentication and accounts

Passwords: 8–72 characters with a letter and a number, hashed with bcrypt (cost 12).
Phones: any Nigerian format (`0803…`, `+234 803…`), stored as `+234XXXXXXXXXX`. Auth endpoints are limited to 20 requests per 15 min per IP.

Every successful auth call returns `{ data: { user, accessToken } }` and sets the `cw_rt` cookie. `user` includes
`role`, `status` and the role profile: `customer { id }`, `restaurant { id, name, slug, status }` or `rider { id, status, isOnline, vehicleType }`.

| Method & path | Auth | Body / notes |
| --- | --- | --- |
| `POST /auth/register` | – | `{ firstName, lastName, email, phone, password }` → customer. 201 |
| `POST /auth/register/vendor` | – | person fields + `restaurant { name, phone, street, area, city, state, latitude, longitude, description?, cuisineTags? }` → vendor + restaurant in `PENDING`, default hours 09:00–21:00. 201 |
| `POST /auth/register/rider` | – | person fields + `vehicleType` (`BICYCLE`/`MOTORCYCLE`/`CAR`), `plateNumber` (required unless bicycle) → rider in `PENDING`. 201 |
| `POST /auth/login` | – | `{ email, password }`. 401 `Incorrect email or password` (same for unknown email); 403 if suspended |
| `POST /auth/refresh` | cookie | Rotates the refresh token. Replaying a token that was rotated more than 10 s ago revokes all of the user's sessions |
| `POST /auth/logout` | cookie | Revokes the refresh token, clears cookie. 204 |
| `POST /auth/forgot-password` | – | `{ email }`. Always 200 with the same message, whether or not the account exists. Emails a link to `APP_URL/reset-password?token=…` valid for 30 min |
| `POST /auth/reset-password` | – | `{ token, password }`. 200 with a message. Token works once; all sessions are signed out. 400 if invalid or expired |
| `GET /auth/me` | bearer | Current user |
| `GET /me` | bearer | Current user |
| `PATCH /me` | bearer | `{ firstName?, lastName?, phone?, avatarUrl? }`. Role, email and status cannot be changed here |
| `POST /me/password` | bearer | `{ currentPassword, newPassword }`. 204; signs out every other device |
| `GET /me/addresses` | customer | Default first |
| `POST /me/addresses` | customer | `{ label, street, area, city, state, latitude, longitude, instructions?, isDefault? }`. First address becomes default; max 10. 201 |
| `PATCH /me/addresses/:id` | customer | Any address field; `isDefault: true` moves the default here |
| `DELETE /me/addresses/:id` | customer | 204; if it was the default, the oldest remaining address becomes default |
| `GET /me/notifications?unread=true&limit=30` | bearer | `{ data: [...], meta: { unreadCount } }` |
| `POST /me/notifications/:id/read` | bearer | 204 |
| `POST /me/notifications/read-all` | bearer | 204 |

**Access rules.** Every request re-reads the user's role and status from the database, so a suspension takes effect immediately even if the access token hasn't expired yet. A user can only see or change their own addresses: someone else's address returns 404, not 403, so ids can't be probed.

**Socket.IO.** Connect with `io(origin, { auth: { token: accessToken } })`. A missing or invalid token is refused with `connect_error` `UNAUTHORIZED`. Once connected, the server emits `ready { userId, role }` and joins the socket to `user:<id>`, plus `restaurant:<id>` (vendor), `rider:<id>` (rider) or `admin`.

## Phase 3: cart, checkout and orders (customers only)

### Cart
One server-side cart per customer, from one restaurant at a time. Every cart call returns the cart:
`{ id, restaurant: { id, name, slug, minOrderAmount, isOpenNow, isAcceptingOrders, ... } | null, items: [{ id, productId, name, unitPrice, quantity, notes, lineTotal, available }], subtotal, itemCount }`.

| Method & path | Body / notes |
| --- | --- |
| `GET /cart` | |
| `POST /cart/items` | `{ productId, quantity=1, notes?, replaceCart? }`. Adding the same product merges quantities (max 50). Item from another restaurant → **409 `CART_RESTAURANT_MISMATCH`** (`details[0].message` = current restaurant) unless `replaceCart: true`. Sold out → 409 |
| `PATCH /cart/items/:itemId` | `{ quantity?, notes? }`; `quantity: 0` removes |
| `DELETE /cart/items/:itemId` | |
| `DELETE /cart` | Empties the cart |
| `POST /cart/quote` | `{ addressId?, promoCode? }` → `{ cart, address, promo: { code, valid, message } , pricing: { subtotal, deliveryFee, serviceFee, discount, total, distanceKm, etaMinutes }, issues: [{ code, message }], canCheckout }` |

Quote issue codes: `CART_EMPTY`, `NO_ADDRESS`, `RESTAURANT_UNAVAILABLE`, `RESTAURANT_PAUSED`, `RESTAURANT_CLOSED`, `ITEMS_UNAVAILABLE`, `BELOW_MINIMUM`, `OUT_OF_RANGE`.
Fees come from the active `fee_configs` row: delivery fee by straight-line distance (base for the first 2 km, then per km, clamped, max 15 km), a 5% service fee capped at ₦800, and the promo discount.

### Orders
| Method & path | Body / notes |
| --- | --- |
| `POST /orders` | `{ addressId, paymentMethod: "CARD" \| "BANK_TRANSFER", promoCode?, specialInstructions? }`. Re-prices the cart from the database in a serializable transaction (client-sent prices or totals are ignored), snapshots items/address/fees, reserves the promo, creates the delivery job, clears the cart. Returns the order in `PENDING_PAYMENT`. 422 `CHECKOUT_BLOCKED` (with the quote issues) or `PROMO_INVALID` |
| `GET /orders?scope=active\|past\|all&page=&limit=` | Own orders, newest first; each has `canCancel`, `reviewed` |
| `GET /orders/:id` | Items, `statusHistory` timeline, payment, delivery (rider and handover code once a rider is assigned), review, `canCancel`, `canReview`. Someone else's order → 404 |
| `POST /orders/:id/cancel` | `{ reason? }`. Allowed before the restaurant accepts (`PENDING_PAYMENT`, `PAYMENT_FAILED`, `PAID`); releases the promo; paid orders get a refund request. Otherwise 409 |
| `POST /orders/:id/reorder` | Replaces the cart with the order's items that are still available, at today's prices → `{ cart, skipped: [names], priceChanged: [{ name, was, now }] }` |
| `POST /orders/:id/review` | `{ restaurantRating 1–5, riderRating?, comment? }`. Delivered orders only, once; updates restaurant and rider averages |

Order statuses and allowed transitions live in `backend/src/services/orderState.js`.

## Phase 4: restaurant dashboard (`/vendor`, VENDOR role with a linked restaurant)

Every route is scoped to the signed-in vendor's own restaurant; ids from another restaurant return 404.

### Restaurant
| Method & path | Body / notes |
| --- | --- |
| `GET /vendor/restaurant` | Profile, `openingHours`, `isOpenNow`, `status` (PENDING restaurants can set up but aren't listed) |
| `PATCH /vendor/restaurant` | Any of `name, description, phone, email, street, area, city, state, latitude, longitude, cuisineTags[≤8], avgPrepMinutes, minOrderAmount (kobo), isAcceptingOrders` |
| `PUT /vendor/restaurant/hours` | `{ hours: [7 × { dayOfWeek 0–6, opensAt "HH:MM", closesAt, isClosed }] }`. Lagos time; closing before opening means past midnight; 00:00–00:00 means 24 hours |
| `POST /vendor/restaurant/images/:kind` | `kind` = `logo` \| `cover`; multipart field `image` (JPG/PNG/WebP, ≤3 MB, type checked from the file bytes). Returns the restaurant |
| `POST /vendor/uploads` | Multipart `image` → `{ url: "/uploads/..." }` for a dish photo |

### Menu
| Method & path | Body / notes |
| --- | --- |
| `GET /vendor/sections` | Sections in order with product counts |
| `POST /vendor/sections` · `PATCH /vendor/sections/:id` | `{ name }` |
| `DELETE /vendor/sections/:id` | Dishes stay and move to "More" |
| `PUT /vendor/sections/order` | `{ ids: [...] }` in the new order |
| `GET /vendor/products?q=&sectionId=` | `sectionId=none` for unsectioned dishes |
| `POST /vendor/products` · `PATCH /vendor/products/:id` | `{ name, description?, price (kobo ≥100), imageUrl? (/uploads/… or https), isAvailable?, menuSectionId?, categoryId? }` |
| `DELETE /vendor/products/:id` | Soft delete: hidden from the menu and removed from carts; past orders keep their snapshot |

### Orders and reports
| Method & path | Body / notes |
| --- | --- |
| `GET /vendor/orders?queue=incoming\|active\|history&page=` | Incoming = paid, waiting for the kitchen. Includes `meta.counts`. Customers appear by first name only; no address |
| `GET /vendor/orders/:id` | Items with requests, timeline, rider once assigned |
| `POST /vendor/orders/:id/accept` · `/preparing` · `/ready` | Moves the order through the state machine; 409 if the move isn't allowed |
| `POST /vendor/orders/:id/reject` | `{ reason }` (required). Releases the promo and opens a refund |
| `GET /vendor/reports?days=7\|30\|90` | `{ totals, today, activeOrders, daily[], monthly[12], topItems[5] }` from delivered orders; money in kobo |

Socket.IO: vendors join `restaurant:<id>` and receive `order:new` when an order is paid and `order:status` on every change.

## Phase 8: payments (`/payments`)

The amount is always the order's `total` from the database. An order becomes `PAID` only after the server verifies the payment with the provider (Paystack `GET /transaction/verify/:reference`, or the test gateway in test mode) and the amount, currency and reference match.

| Method & path | Who | Body / notes |
| --- | --- | --- |
| `GET /payments/config` | anyone | `{ mode: "test" \| "paystack" }` |
| `POST /payments/initialize` | customer | `{ orderId }` → `{ reference, authorizationUrl, testMode }`. Order must be `PENDING_PAYMENT` or `PAYMENT_FAILED` (else 409). An open link from the last 20 minutes is reused |
| `GET /payments/verify/:reference` | customer (own) | Verifies with the provider, applies the result idempotently → `{ payment, order }`. Used by `/checkout/callback` |
| `POST /payments/webhook/paystack` | Paystack | Requires a valid `x-paystack-signature` (HMAC-SHA512 of the raw body with the secret key), else 401. `charge.success` is re-verified through the API before applying; `refund.*` events update refunds. 404 in test mode |
| `GET /payments/test/:reference` | customer (own) | Test gateway only (`PAYMENT_MODE=test`, else 404): charge details |
| `POST /payments/test/:reference/complete` | customer (own) | Test gateway only: `{ outcome: "success" \| "failed" \| "abandoned" }`, then runs the same verification. 409 if already completed |

Outcomes:
- **Success:** payment `SUCCESS`, ledger `CUSTOMER_PAYMENT` credit, order → `PAID` (restaurant gets `order:new`). Re-verifying changes nothing.
- **Declined:** payment `FAILED`, order → `PAYMENT_FAILED` (the customer can retry with a new reference).
- **Amount mismatch:** payment `FAILED` ("held for review"), order untouched, logged.
- **Paid after cancellation / duplicate payment:** recorded, then refunded automatically.
- **Cancelled or rejected after payment:** a refund is created and sent to the provider. When processed: refund `PROCESSED`, ledger `CUSTOMER_REFUND` debit, payment and order `REFUNDED`, customer notified.
- **Never paid:** every 5 minutes the server re-checks open payments and cancels orders unpaid after 30 minutes.

## Phases 5 and 7: riders, dispatch and live tracking

### Rider (`/rider`, RIDER role)
| Method & path | Body / notes |
| --- | --- |
| `GET /rider/me` | Profile, online state, `activeDelivery`, live `offers` (with `pickupKm`), today's earnings |
| `PATCH /rider/me` | `{ vehicleType?, plateNumber? }` |
| `PUT /rider/me/online` | `{ isOnline, latitude?, longitude? }`. Approved riders only (403 otherwise). Going online needs a location; going offline is refused (409) during a delivery |
| `POST /rider/me/location` | `{ latitude, longitude }` GPS ping (~every 10 s from the app). During a delivery it stores a breadcrumb (at most one per 8 s) and emits `delivery:location` to `order:<id>` |
| `GET /rider/offers` | Live offers |
| `POST /rider/offers/:id/accept` · `/reject` | Accept is first-come: 409 if another rider got it, the offer expired, or you're already on a delivery |
| `GET /rider/deliveries?scope=active\|history&page=` | Customer phone is shown only while the delivery is yours and active |
| `GET /rider/deliveries/:id` | |
| `POST /rider/deliveries/:id/pickup` | ASSIGNED → PICKED_UP (order PICKED_UP) |
| `POST /rider/deliveries/:id/start` | PICKED_UP → IN_TRANSIT (order OUT_FOR_DELIVERY) |
| `POST /rider/deliveries/:id/deliver` | `{ code }` the customer's 4-digit handover code. Wrong code 422; 5 wrong codes lock it for 10 minutes (429). On success: order DELIVERED and ledger rows `PLATFORM_COMMISSION`, `VENDOR_EARNING`, `RIDER_EARNING` |
| `POST /rider/deliveries/:id/release` | `{ reason? }` before pickup only: hands the job back; order returns to READY_FOR_PICKUP and is offered to other riders |
| `GET /rider/earnings?days=7\|30\|90` | Totals, today, daily series, recent payouts, rating (from the ledger) |

### Dispatch
When the restaurant marks an order ready, offers go to the 3 nearest free riders who are approved, online, seen in the last 10 minutes and within 10 km of the restaurant. Each offer lasts 60 seconds. A background loop (every 20 s) expires old offers and re-offers waiting deliveries; riders who declined aren't asked again. Riders with no location update for 15 minutes are set offline.

### Customer tracking
| Method & path | Notes |
| --- | --- |
| `GET /orders/:id/tracking` | Restaurant and drop-off points; the rider's latest position and route only while the order is RIDER_ASSIGNED, PICKED_UP or OUT_FOR_DELIVERY |

Socket.IO: emit `order:join` `{ orderId }` (customer, restaurant, assigned rider or admin only) to receive `delivery:location` and `order:status` for that order. Riders receive `delivery:offer` in `rider:<id>`.

## Phase 6: administration (`/admin`, ADMIN role) and complaints

Every change made here is written to the audit log (`audit_logs`) with who did it.

| Method & path | Body / notes |
| --- | --- |
| `GET /admin/stats` | Users by role, pending approvals, failed refunds, open complaints, riders online, active orders by status, today's orders/GMV/revenue, 14-day series, latest orders |
| `GET /admin/users?role=&status=&q=&page=` | |
| `PATCH /admin/users/:id/status` | `{ status: ACTIVE\|SUSPENDED, reason? }`. Suspending revokes all sessions at once; admins and yourself can't be suspended; riders mid-delivery can't be (409) |
| `GET /admin/restaurants?status=&q=` · `PATCH /admin/restaurants/:id/status` | `{ status: APPROVED\|REJECTED\|SUSPENDED, reason }` (reason required unless approving). Owner notified |
| `GET /admin/riders?status=&q=` · `PATCH /admin/riders/:id/status` | Same body. Non-approved riders go offline and lose pending offers |
| `GET/POST /admin/categories`, `PATCH/DELETE /admin/categories/:id` | Delete hides a category that dishes still use |
| `GET /admin/promotions?state=active\|inactive\|all`, `POST`, `PATCH /admin/promotions/:id` | `value` is basis points for PERCENTAGE (≤ 10000), kobo for FIXED |
| `GET /admin/fees` · `PUT /admin/fees` | Fees are versioned: saving creates a new active row; old orders keep their snapshot |
| `POST /admin/fees/preview` | `{ cfg, subtotal, distanceKm }` → what the customer pays and who gets what |
| `GET /admin/orders?status=active\|<STATUS>&q=` · `GET /admin/orders/:id` | Full detail incl. timeline, payments, refunds, ledger (handover code hidden) |
| `POST /admin/orders/:id/cancel` | `{ reason }`; allowed up to RIDER_ASSIGNED; paid orders refunded automatically |
| `GET /admin/payments?status=&q=` · `GET /admin/refunds?status=` · `POST /admin/refunds/:id/retry` | |
| `GET /admin/reports?days=7\|30\|90` | GMV, commission, service fees, delivery margin, rider payouts, discounts, refunds, revenue; daily series; top restaurants |
| `GET /admin/complaints?status=` · `PATCH /admin/complaints/:id` | `{ status, resolution? }`; resolving or closing needs a reply, which is sent to the reporter |
| `GET /admin/audit` | Audit log, newest first |

Any signed-in user:
| Method & path | Body / notes |
| --- | --- |
| `POST /complaints` | `{ orderId?, subject, description }`; the order must be one you were part of; max 5 open |
| `GET /complaints/mine` | Your reports with replies |
