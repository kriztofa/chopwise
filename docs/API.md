# Chopwise REST API

Base URL: `/api/v1` (development: `http://localhost:4000/api/v1`, or through the web app's proxy).

## Conventions

- JSON in and out. Money is integer **kobo** (`450000` = ₦4,500).
- Success: `{ "data": ..., "meta"?: {...} }`.
- Error: `{ "error": { "code": "UNPROCESSABLE|BAD_REQUEST|UNAUTHORIZED|FORBIDDEN|NOT_FOUND|CONFLICT|RATE_LIMITED|...", "message": "...", "details"?: [{ "field", "message" }] } }`.
- Validation errors return **422** with a `details` list of `{ field, message }`.
- Rate limits: 600 requests / 15 min per IP on the API; 20 / 15 min on auth endpoints (Phase 2). Limit headers follow `RateLimit` draft-7.
- Auth (from Phase 2): `Authorization: Bearer <accessToken>`; refresh token in an httpOnly cookie.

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

### `GET /restaurants?city=Lagos&limit=24`
Approved restaurants, highest rated first. `limit` 1–100 (default 24); `city` is case-insensitive.
```json
{ "data": [{ "id": "uuid", "name": "Ofada Junction", "slug": "ofada-junction", "area": "Lekki Phase 1", "city": "Lagos",
  "cuisineTags": ["Nigerian", "Rice"], "avgPrepMinutes": 25, "minOrderAmount": 150000, "ratingAvg": 4.7, "ratingCount": 7,
  "isAcceptingOrders": true, "coverUrl": "https://...", "logoUrl": "https://..." }] }
```

## Planned (documented as each phase lands)

| Phase | Group | Endpoints |
| --- | --- | --- |
| 2 | `/auth` | register (customer, vendor, rider), login, refresh, logout, me |
| 2–3 | `/me` | profile, password, addresses CRUD, notifications |
| 3 | catalog | restaurant detail + menu, search (restaurants, meals), filters (category, price, rating, open now) |
| 3 | `/cart` | get, add/update/remove items, notes, apply promo, quote (fees + totals) |
| 3, 7 | `/orders` | checkout, list, detail + timeline, cancel, reorder, review |
| 4 | `/vendor` | onboarding, profile, images, hours, menu sections, products, order queue + transitions, sales reports |
| 5 | `/rider` | onboarding, online/offline, location, offers accept/reject, active delivery, status, confirm, earnings |
| 6 | `/admin` | stats, users, restaurants approve/suspend, riders, categories, promotions, fee config, payments, reports, complaints |
| 8 | `/payments` | initialize, verify, Paystack webhook, refunds |
