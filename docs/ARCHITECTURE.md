# Architecture

## Shape

```
React (Vite)  ──HTTP/JSON──▶  Express routes ──▶ services ──▶ Prisma ──▶ PostgreSQL
                                   │
                                   └─ Zod validation, JWT auth, error mapping
```

Routes read the request and choose a status code. Business rules live in modules (`availability.ts`, `bookings.ts`). Prisma is the only thing that talks SQL, except for the two guarantees Prisma cannot express (below), which live in `prisma/sql/constraints.sql`.

## Booking flow

1. `POST /api/bookings` validates shape (Zod) and resolves the service.
2. `assertBookable` checks: future, lead time, advance window, day window (weekly hours overridden by schedule exceptions), inside opening hours, fits before closing, not inside the break.
3. The offer is re-validated server-side (window, redemptions, service coverage) and the price is computed in `Decimal`.
4. Inside a `SERIALIZABLE` transaction: booking reference from `booking_reference_seq`, the offer counter increments, the booking, its `CASH/PENDING` payment row and a `QUEUED` notification are written.
5. Overlap is prevented by the database, not by the check above: `bookings_no_overlap` is an exclusion constraint on `tstzrange(starts_at, ends_at)` for live statuses. The losing request gets `409 SLOT_TAKEN`.
6. An audit row records who booked what.

## Availability

Slots are generated on a fixed grid from the day's opening minute at `slotIntervalMinutes`, dropped when they collide with the break, with the lead-time cutoff, or with an existing booking plus `bufferMinutes` on each side. The endpoint returns every slot with an `available` flag so the UI can grey out taken times without a second call.

## Time

Everything is stored as `timestamptz` in UTC. Shop rules are expressed in the shop timezone (`Africa/Cairo`, DST-aware via Luxon) and converted at the edge: business hours as minutes from midnight, exceptions as calendar dates.

## Money

`Decimal(10,2)` end to end. Percentages round half-up at 2 decimals; a fixed discount never exceeds the price. Amounts are serialized as strings so no float ever touches them.
