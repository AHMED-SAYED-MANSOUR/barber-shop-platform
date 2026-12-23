# Decisions

**Double-booking guard is a database constraint, not a check.** `bookings_no_overlap` is a GiST exclusion constraint on `tstzrange(starts_at, ends_at)` limited to `PENDING`/`CONFIRMED`. Two requests racing for 11:00 both pass the application check, one insert loses at commit and is mapped to `409 SLOT_TAKEN`. An advisory lock was rejected: it serialises the whole shop and has to be remembered by every future writer. The constraint cannot be forgotten.

**`SERIALIZABLE` for the booking transaction** so the offer counter and the booking are consistent under contention; the exclusion constraint remains the final authority on time.

**Refresh tokens rotate, and reuse revokes the family.** Each token is stored only as a SHA-256 hash with a `familyId`; presenting a rotated token kills every live token in that family, which is what turns a stolen cookie into a short-lived problem.

**Business hours are minutes from midnight in the shop timezone.** Storing `time` columns invites the DST bug where 23:30 + 90 minutes is not 01:00. Minutes plus a calendar date converts once, at the edge, with Luxon.

**Money is `Decimal(10,2)` and serialized as strings.** `Float` was never an option; strings keep the browser from rounding.

**`tstzrange` half-open intervals** so a booking ending at 12:00 and one starting at 12:00 do not collide.

**One chair, for now.** The constraint is shop-wide. Multiple barbers means adding `barberId` to the exclusion constraint (`btree_gist` on `barber_id WITH =`) rather than rewriting the booking flow.

**Placeholder brand.** "Fade & Blade" and its seeded content are stand-ins configured in `shop_settings`; the real shop name, address, prices and photos are a data change, not a code change.
