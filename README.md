# Fade & Blade — barber shop platform

Booking platform for a single-chair barber shop: a customer website wired to a real API and a real PostgreSQL database, built to grow into the admin dashboard (phase 2).

**Phase 1 scope (this repo):** data model, auth, catalogue, business hours and exceptions, availability engine, bookings with cancel/reschedule, the customer site, and tests for the booking engine. The admin dashboard is phase 2.

## Stack

| Layer | Choice |
| --- | --- |
| API | Node 20+, Express 4, TypeScript, Zod, Prisma |
| DB | PostgreSQL 14+ (developed against 19), UUID keys, `Decimal(10,2)` money, `timestamptz` |
| Auth | JWT access token (15 min) + rotating refresh token in an httpOnly cookie |
| Web | React 18, Vite, TypeScript, Tailwind, TanStack Query, React Router, GSAP + Lenis |
| Tests | Vitest + Supertest against a real PostgreSQL database |

## Run it

```bash
npm run install:all           # root, server and web dependencies
cp .env.example server/.env   # then edit the secrets and DATABASE_URL

# 1. a database (skip if you already have Postgres)
npm i -D embedded-postgres
npm run db:up                 # prints the DATABASE_URL to paste into server/.env

# 2. schema + data
npm run db:migrate            # prisma migrate deploy, then the SQL Prisma cannot express
npm run db:seed

# 3. dev servers
npm run dev                   # API on :4000, site on :5173 (Vite proxies /api)
```

Seeded logins (password `Password123!`):

- `admin@fadeandblade.test` — ADMIN
- `ahmed@example.com` — CUSTOMER

## Test it

```bash
# point DATABASE_URL at a disposable database first, e.g.
# postgresql://postgres:postgres@127.0.0.1:55432/barber_test?schema=public
npm test
```

The suite runs migrations and the SQL constraints itself, then covers: booking creation, two simultaneous bookings for one slot, overlapping durations, closed days, outside hours, expired offers, availability reflection, cancellation rules and rescheduling.

## Layout

```
server/    Express API, Prisma schema, migrations, seed, tests
web/       React customer site
docs/      architecture, API, decisions
scripts/   local database helper
```

## What phase 1 does not do yet

- No admin dashboard (services, offers, hours, exceptions and gallery are seed/API only).
- No email/SMS delivery: notifications are written to the `notifications` table as `QUEUED`; a worker is phase 2.
- No online payment: every booking gets a `CASH`/`PENDING` payment row; the card provider integration is phase 3.
- No loyalty accrual yet beyond the ledger and `loyaltyPoints` field.
- No gallery images shipped: the seed references `/gallery/*.jpg` which are placeholders.
