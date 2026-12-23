# API

Base path `/api`. JSON in, JSON out. Auth is `Authorization: Bearer <accessToken>`; the refresh token lives in an httpOnly cookie scoped to `/api/auth`.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | — | liveness |
| POST | `/auth/register` | — | create account, returns access token + sets refresh cookie |
| POST | `/auth/login` | — | sign in |
| POST | `/auth/refresh` | cookie | rotate refresh token, returns a new access token |
| POST | `/auth/logout` | cookie | revoke the presented refresh token |
| GET | `/auth/me` | user | profile, loyalty points, upcoming count |
| GET | `/services` | — | active services with prices and durations |
| GET | `/services/:slug` | — | one service |
| GET | `/offers` | — | live offers only (started, not expired) |
| GET | `/gallery` | — | published portfolio items |
| GET | `/shop` | — | public shop settings |
| GET | `/availability?date=YYYY-MM-DD&serviceSlug=…` | — | slots with `available` flags |
| POST | `/bookings` | user | create a booking |
| GET | `/bookings/mine` | user | own bookings |
| GET | `/bookings/:id` | owner/staff | one booking |
| POST | `/bookings/:id/cancel` | owner/staff | cancel (customer: inside the window) |
| PATCH | `/bookings/:id/reschedule` | owner/staff | move to another slot |

## Errors

`{ "error": { "code": "SLOT_TAKEN", "message": "…", "details": { … } } }`

Booking-relevant codes: `SLOT_TAKEN`, `SHOP_CLOSED`, `OUTSIDE_HOURS`, `OFFER_EXPIRED`, `OFFER_EXHAUSTED`, `OFFER_NOT_APPLICABLE`, `CANCELLATION_WINDOW_PASSED`, `VALIDATION_ERROR` (`400`).

## Booking payload

```json
{
  "serviceSlug": "signature-cut",
  "startsAt": "2026-12-26T11:00:00+02:00",
  "offerCode": "FIRST20",
  "notes": "Number 2 on the sides"
}
```

`startsAt` must carry an offset. The response includes `reference` (`BK-100001`), `date`, `time`, `priceOriginal`, `discountAmount`, `priceTotal`.
