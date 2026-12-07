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

### `GET /restaurants?city=Lagos&limit=24`
Approved restaurants, highest rated first. `limit` 1–100 (default 24); `city` is case-insensitive.
```json
{ "data": [{ "id": "uuid", "name": "Ofada Junction", "slug": "ofada-junction", "area": "Lekki Phase 1", "city": "Lagos",
  "cuisineTags": ["Nigerian", "Rice"], "avgPrepMinutes": 25, "minOrderAmount": 150000, "ratingAvg": 4.7, "ratingCount": 7,
  "isAcceptingOrders": true, "coverUrl": "https://...", "logoUrl": "https://..." }] }
```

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

## Planned (documented as each phase lands)

| Phase | Group | Endpoints |
| --- | --- | --- |
| 3 | catalog | restaurant detail + menu, search (restaurants, meals), filters (category, price, rating, open now) |
| 3 | `/cart` | get, add/update/remove items, notes, apply promo, quote (fees + totals) |
| 3, 7 | `/orders` | checkout, list, detail + timeline, cancel, reorder, review |
| 4 | `/vendor` | onboarding, profile, images, hours, menu sections, products, order queue + transitions, sales reports |
| 5 | `/rider` | onboarding, online/offline, location, offers accept/reject, active delivery, status, confirm, earnings |
| 6 | `/admin` | stats, users, restaurants approve/suspend, riders, categories, promotions, fee config, payments, reports, complaints |
| 8 | `/payments` | initialize, verify, Paystack webhook, refunds |
