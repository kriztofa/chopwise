# Deploying Chopwise

Chopwise is three pieces: a PostgreSQL database, the Express API (also serves Socket.IO and uploaded
images), and the React web app (static files). This guide covers two ways to run them in production:
Docker Compose on one server, or Render's managed services.

## Before you start: checklist

| Item | Why |
| --- | --- |
| A domain with HTTPS | Cookies, Paystack callbacks and geolocation all need HTTPS |
| Paystack **live** secret and public keys | `PAYMENT_MODE=test` is refused in production |
| A Resend account, API key and a verified sending domain | Password-reset emails. `MAIL_MODE=log` is refused in production |
| Two random JWT secrets, 48+ bytes each | `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| A strong database password | |
| A backup plan for the database and uploads | See [Backups](#backups) |

Never seed a production database. `npm run db:seed` creates sample accounts with a shared password.

## Environment variables (API)

| Variable | Production value |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | `4000` (or what your host gives you) |
| `DATABASE_URL` | `postgresql://user:pass@host:5432/chopwise?schema=public` |
| `CLIENT_ORIGINS` | The web app's origin(s), comma separated, e.g. `https://chopwise.ng`. Only these may call the API with cookies |
| `APP_URL` | The web app's public URL; used in password-reset links |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Two different random strings, 32+ characters |
| `JWT_ACCESS_TTL` | Default `15m` |
| `JWT_REFRESH_TTL_DAYS` | Default `30` |
| `PAYMENT_MODE` | `paystack` |
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY` | From the Paystack dashboard → Settings → API Keys & Webhooks |
| `PAYSTACK_CALLBACK_URL` | `https://<web app>/checkout/callback` |
| `COOKIE_SAMESITE` | `lax` when web and API share a site (same domain or subdomains of one domain); `none` when they are on different sites (see below) |
| `MAIL_MODE` | `resend` |
| `RESEND_API_KEY`, `MAIL_FROM` | e.g. `Chopwise <no-reply@chopwise.ng>`; the domain must be verified in Resend |

The API validates all of these at start-up and exits with a clear message if one is missing or wrong.

**Web app build variable:** `VITE_API_URL` is the API's origin (e.g. `https://api.chopwise.ng`). Leave it
empty when the web app and API are served from the same origin (the Docker setup below does this).

### Cookies: same site or not

The refresh token lives in an `httpOnly` cookie. Browsers only send it if the cookie's SameSite rule allows:

- **Same site** (recommended): `chopwise.ng` and `api.chopwise.ng`, or everything behind one origin.
  Use `COOKIE_SAMESITE=lax`.
- **Different sites** (e.g. `chopwise.onrender.com` and `chopwise-api.onrender.com`; each `onrender.com`
  subdomain counts as its own site). Use `COOKIE_SAMESITE=none`; the cookie is then always `Secure`.
  Some browsers block third-party cookies entirely, so prefer a custom domain for both.

## Option A: Docker Compose (one server)

Files in the repo: `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`,
`.env.docker.example`.

```bash
cp .env.docker.example .env.docker     # fill in every value; never commit this file
docker compose --env-file .env.docker up -d --build
```

What runs:

- `db`: PostgreSQL 16, data in the `db-data` volume. Not exposed outside the Docker network.
- `api`: runs `prisma migrate deploy` on every start (never seeds), then the server. Uploaded images are kept in
  the `uploads` volume.
- `web`: nginx serving the built app on `WEB_PORT` (default 8080), with security headers and a CSP. It forwards
  `/api`, `/uploads` and `/socket.io` to the API, so everything is one origin and `COOKIE_SAMESITE=lax` works.

Put a TLS-terminating proxy in front of `web` (Caddy, Traefik, nginx with Let's Encrypt, or a cloud load
balancer) and point your domain at it. Set `PUBLIC_URL` to that HTTPS address.

Updating: `git pull && docker compose --env-file .env.docker up -d --build`. Migrations apply automatically.

Logs: `docker compose logs -f api`.

## Option B: Render

1. **PostgreSQL:** create a Render Postgres instance. Copy its *internal* connection string.
2. **API (Web Service):** root directory `backend`, runtime Node.
   - Build command: `npm ci --include=dev && npx prisma generate`
   - Pre-deploy command: `npx prisma migrate deploy`
   - Start command: `node src/server.js`
   - Health check path: `/api/v1/health`
   - Add the environment variables above.
   - Add a **persistent disk** mounted at `/opt/render/project/src/backend/uploads` (Render's filesystem is
     otherwise wiped on each deploy), or move uploads to object storage (see below).
3. **Web app (Static Site):** root directory `frontend`, build `npm ci && npm run build`, publish `dist`.
   - Set `VITE_API_URL` to the API's URL.
   - Add a rewrite rule `/*` → `/index.html` so deep links work.
   - Add the security headers from `frontend/nginx.conf` under Headers. Add the API origin (`https://…` and `wss://…`) to the CSP's `connect-src`.
4. Use custom domains for both (e.g. `chopwise.ng` and `api.chopwise.ng`) so `COOKIE_SAMESITE=lax` works.
   Without them, set `COOKIE_SAMESITE=none`.

Free Render services sleep when idle, which pauses the dispatcher and the unpaid-order sweeper. Use a paid
instance for the API.

## Paystack setup

1. In the Paystack dashboard → Settings → API Keys & Webhooks, set the **webhook URL** to
   `https://<api origin>/api/v1/payments/webhook/paystack`.
   With the Docker setup that is `https://<your domain>/api/v1/payments/webhook/paystack`.
2. Set the **callback URL** to `https://<web app>/checkout/callback` (also sent with every transaction).
3. The API verifies the webhook's HMAC-SHA512 signature with your secret key, then re-checks the transaction
   with Paystack before marking anything paid. Orders are never marked paid from the browser.
4. Do one small real payment and one refund (cancel the order as admin) before launch, and check both appear
   under Admin → Payments.

## Uploaded images

Images are validated by their bytes, renamed randomly and stored on disk in `backend/uploads`. That disk must
persist (Docker volume or Render disk) and be backed up. With more than one API instance, move uploads to object
storage (S3, Cloudflare R2, Backblaze B2): replace the save step in `backend/src/lib/uploads.js` and store the
returned public URL. Nothing else needs to change, because the database stores the URL.

## Scaling past one API instance

The API is built for one instance. Before running two or more:

- Move rate limits from memory to Redis (`rate-limit-redis`).
- Add the Socket.IO Redis adapter so live tracking reaches everyone.
- Run the dispatcher and the unpaid-order sweeper (`setInterval` jobs in `server.js`) on one instance only.
  They are written to be safe if two run at once, but one is enough.
- Move uploads to object storage.

## Backups

- **Database:** Render Postgres has daily backups on paid plans. With Docker, run a nightly dump and copy it off
  the server:

  ```bash
  docker compose exec -T db pg_dump -U chopwise -Fc chopwise > chopwise-$(date +%F).dump
  # restore: docker compose exec -T db pg_restore -U chopwise -d chopwise --clean < file.dump
  ```

  Test a restore at least once.
- **Uploads:** back up the `uploads` volume (or rely on your object storage's versioning).

## Security notes

- Helmet headers, a CORS allow-list, 1 MB JSON body limit (413 above it), 3 MB image uploads checked by file bytes, per-IP rate limits (stricter on
  auth), bcrypt cost 12, short-lived access tokens with rotating refresh tokens and reuse detection.
- Password-reset tokens are stored hashed, expire in 30 minutes, work once, and end all sessions on use.
  The forgot-password response is the same whether or not the email exists.
- Every admin action is written to the audit log (Admin → Activity).
- **Dependency audit (2026-12-08):** the frontend has no known advisories. The backend's remaining advisories
  are in tools, not in code that serves requests: `effect` and `deepmerge-ts` come with the Prisma 6
  command-line tool (only runs migrations at deploy time), and `minimatch` comes with `nodemon` (development
  only; no patched 10.x release yet). These are accepted for now. The fix is the
  Prisma 7 upgrade, a major version with breaking changes, planned as separate work. `ws` was pinned to a
  patched version through `overrides`.
- Keep secrets in your host's secret store, never in the repo. Rotate the JWT secrets if they leak (this
  signs everyone out).
