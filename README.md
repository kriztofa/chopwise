# Chopwise

A full-stack food delivery platform for the Nigerian market: customers order from local restaurants,
vendors run their kitchens from a dashboard, riders deliver with live tracking, and admins run the platform.

**Stack:** React 19 + Vite + Tailwind CSS 4 · Node.js + Express 5 · PostgreSQL + Prisma 6 · JWT · Socket.IO · Paystack

> Status: **all 9 phases complete**: customer app, restaurant dashboard, payments, riders with live tracking, admin dashboard, password reset, and a deployment setup. See [PROGRESS.md](PROGRESS.md).

## Repository layout

```
chopwise/
├── backend/                 Express REST API + Socket.IO
│   ├── prisma/              schema.prisma, migrations/, seed.js
│   ├── src/                 config, routes, validators, controllers, services, middleware, sockets, utils
│   ├── test/                node:test tests
│   └── .env.example
├── frontend/                React app (customer, vendor, rider, admin areas)
│   ├── src/components/ui    design-system components
│   ├── src/components/layout
│   ├── src/features/        feature modules (restaurants, cart, orders, ...)
│   ├── src/pages/           route pages
│   ├── src/hooks/, src/lib/ data hooks, API client, formatting
│   └── .env.example
├── docs/                    ARCHITECTURE.md, DATABASE.md, API.md
├── PROGRESS.md              done / in progress / outstanding
└── package.json             root scripts (dev runs API + web together)
```

## Prerequisites

- Node.js 20+ (developed on 22)
- PostgreSQL 14+ (developed on 16)

## Install and run (development)

```bash
# 1. Install dependencies
npm install && npm run install:all

# 2. Create the database (adjust user/password as you like)
psql -U postgres -c "CREATE USER chopwise WITH PASSWORD 'chopwise' CREATEDB;"
psql -U postgres -c "CREATE DATABASE chopwise OWNER chopwise;"

# 3. Configure the API
cp backend/.env.example backend/.env
#    then set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET to long random strings:
#    node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

# 4. Create tables and load sample data
npm run db:migrate      # applies prisma/migrations
npm run db:seed         # Lagos & Abuja restaurants, menus, users, 90 past orders

# 5. Start API (http://localhost:4000) and web app (http://localhost:5173)
npm run dev
```

The web app proxies `/api` and `/socket.io` to the API in development, so no CORS setup is needed.

### Sample accounts (development seed)

Every seeded account uses the password **`Password123!`**.

| Role | Email |
| --- | --- |
| Admin | `admin@chopwise.test` |
| Customer | `ada@chopwise.test`, `tunde@chopwise.test`, `halima@chopwise.test` (Abuja) |
| Vendor | `ofada-junction@chopwise.test`, `the-suya-lab@chopwise.test`, `crust-and-co-pizzeria@chopwise.test` |
| Vendor (pending approval) | `golden-wings@chopwise.test` |
| Rider | `musa.rider@chopwise.test`, `kelechi.rider@chopwise.test`, `yusuf.rider@chopwise.test` (Abuja) |
| Rider (pending approval) | `sola.rider@chopwise.test` |

Promo codes: `WELCOME10`, `FREEDELIVERY`, `CHOP500` (active), `DETTYDEC` (expired).

## Useful scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | API + web with reload |
| `npm test` | backend tests (needs the database running; creates and removes its own test users) |
| `npm run db:reset` | drop, re-migrate and re-seed the dev database |
| `npm --prefix backend run db:studio` | browse the database in Prisma Studio |
| `npm run build` | production build of the web app into `frontend/dist` |

## Payments

Out of the box `PAYMENT_MODE=test`: checkout opens a clearly labelled **test payment page** where you approve, decline or abandon the payment. No money moves and Paystack isn't called, but the server still verifies the result before marking anything paid.

To use real Paystack checkout (test keys recommended in development):

1. Copy your keys from Paystack Dashboard → Settings → API Keys & Webhooks into `backend/.env`: `PAYMENT_MODE=paystack`, `PAYSTACK_SECRET_KEY=sk_test_...`, `PAYSTACK_PUBLIC_KEY=pk_test_...`.
2. Set the webhook URL to `https://<your-api>/api/v1/payments/webhook/paystack`. Locally, expose port 4000 with a tunnel (cloudflared, ngrok) for webhooks; without it, payments are confirmed when the customer returns to `/checkout/callback`.
3. Restart the API. Paystack's test cards are listed at https://paystack.com/docs/payments/test-payments/.

Unpaid orders are cancelled after 30 minutes. Cancelled or rejected paid orders are refunded through the provider automatically.

## Trying a delivery end to end

Open three browser windows (or one normal and two private windows):
1. **Rider** `musa.rider@chopwise.test` → Rider home → **Go online** (allow location). If your computer isn't in Lagos, use **Test location** (development only) and pick Yaba.
2. **Customer** `ada@chopwise.test` → order from Wrap District → pay on the test payment page.
3. **Restaurant** `wrap-district@chopwise.test` → Orders → Accept → Start preparing → Ready for pickup.
4. Musa gets the request → Accept → picked up → start trip → enter the code shown on Ada's order page.

## Production

```bash
cd backend && npm ci --omit=dev && npx prisma migrate deploy && NODE_ENV=production npm start
cd frontend && npm ci && VITE_API_URL=https://api.example.com npm run build   # serve dist/ from a CDN or static host
```

In production the API refuses to start with `PAYMENT_MODE=test`, and never seed a production database.
For Docker Compose or Render, the environment checklist, Paystack webhooks and backups, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Docs

- [Architecture](docs/ARCHITECTURE.md): system diagram, layering, order lifecycle, real-time rooms
- [Database](docs/DATABASE.md): tables, relationships, constraints, migrations
- [API](docs/API.md): every endpoint
- [Deployment](docs/DEPLOYMENT.md): Docker / Render, environment, Paystack webhook, backups

## Brand

"Chopwise" and its logo are an original working identity for this project. It is inspired by the
functionality of food delivery apps in Nigeria and uses none of their names, logos, code or assets.
Sample food photos are hot-linked from Unsplash (free licence) for development and should be replaced with
the restaurants' own uploads in production.
