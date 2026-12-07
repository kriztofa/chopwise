# Database reference

PostgreSQL 14+ (developed on 16). Schema source: `backend/prisma/schema.prisma`.
Migrations: `backend/prisma/migrations/`. All primary keys are UUIDs; all money is integer **kobo**.

## Tables

| Table | Purpose | Key relations and constraints |
| --- | --- | --- |
| `users` | Login identity for every role | unique `email`, unique `phone`; `role` ∈ CUSTOMER/VENDOR/RIDER/ADMIN; `status` ACTIVE/SUSPENDED |
| `refresh_tokens` | Hashed refresh tokens for session rotation/revocation | FK `user_id` (cascade) |
| `customers` | Customer profile | 1–1 `users` |
| `addresses` | Saved delivery addresses with coordinates | FK `customer_id`; partial unique index: one default per customer; lat/lng range CHECK |
| `restaurants` | Vendor storefront | 1–1 owner `users`; unique `slug`; `status` PENDING/APPROVED/REJECTED/SUSPENDED; trigram index on name |
| `opening_hours` | Weekly hours | unique (`restaurant_id`, `day_of_week`); day 0–6 and `HH:MM` CHECKs |
| `categories` | Platform discovery categories (admin managed) | unique name/slug |
| `menu_sections` | A restaurant's own menu groups | unique (`restaurant_id`, `name`) |
| `products` | Menu items | FK restaurant, section, category; `price ≥ 0`; soft delete via `deleted_at`; trigram index on name |
| `carts`, `cart_items` | Server-side cart, one restaurant at a time | unique cart per customer; unique product per cart; quantity 1–50 |
| `promotions` | Discount codes | unique uppercase `code`; type-specific `value` CHECK; `ends_at > starts_at` |
| `promotion_redemptions` | Who used which code on which order | unique `order_id` |
| `fee_configs` | Delivery fee, service fee, commission, rider share | partial unique index: only one active row |
| `orders` | Order header with frozen money and address snapshot | unique `code`; CHECK `total = subtotal + delivery_fee + service_fee − discount`; indexes for customer history, vendor queue, admin monitoring |
| `order_items` | Line items with **snapshot** `product_name` and `unit_price` | `product_id` nullable (SET NULL); CHECK `line_total = unit_price × quantity` |
| `order_status_history` | Append-only status timeline | FK order (cascade), actor user (set null) |
| `payments` | Each payment attempt (Paystack or TEST) | unique `reference`; partial unique index: one SUCCESS per order |
| `refunds` | Refunds against a payment | amount > 0 |
| `transactions` | Money ledger (payments, refunds, commissions, earnings, payouts) | amount > 0, direction CREDIT/DEBIT; indexed by type/user/restaurant/date |
| `riders` | Rider profile, availability, live position | 1–1 `users`; index (`status`, `is_online`) |
| `deliveries` | Delivery job per order with pickup/drop-off snapshot and handover code | unique `order_id`; `rider_earning ≤ fee` |
| `delivery_offers` | Requests sent to riders (accept/reject/expire) | unique (`delivery_id`, `rider_id`) |
| `delivery_locations` | GPS breadcrumbs during delivery | index (`delivery_id`, `recorded_at`) |
| `reviews` | Restaurant and rider rating per order | unique `order_id`; ratings 1–5 CHECK |
| `notifications` | In-app notifications | index (`user_id`, `read_at`, `created_at`) |
| `complaints` | Disputes raised by users, handled by admins | status OPEN/IN_REVIEW/RESOLVED/REJECTED |

## Why snapshots

`order_items.product_name`/`unit_price`, `orders.restaurant_name`, `orders.delivery_*` and all fee columns
are copied at checkout. A vendor can rename, reprice or delete a product, and a customer can edit or delete an
address, and every past receipt, report and refund still shows what was actually bought and paid.

## Migrations

```bash
cd backend
npx prisma migrate dev --name <change>   # create + apply a migration in development
npx prisma migrate deploy                # apply pending migrations in production/CI
npx prisma migrate reset --force         # drop, re-migrate and re-seed (development only)
```

Constraints that Prisma's schema language can't express (CHECKs, partial unique indexes, trigram indexes)
are hand-written at the end of `migrations/*_init/migration.sql`. When adding similar constraints later,
create the migration with `--create-only`, append the SQL, then run `migrate dev`.
