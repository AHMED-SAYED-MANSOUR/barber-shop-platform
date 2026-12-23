-- Database-level guarantees Prisma's schema language cannot express.
-- Applied by `npm run db:migrate` (see prisma/apply-constraints.ts). Safe to run repeatedly.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- A single chair: no two live bookings may overlap in time, whatever the application does.
-- Cancelled / completed / no-show rows fall out of the constraint so history is kept.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_no_overlap') THEN
    ALTER TABLE "bookings"
      ADD CONSTRAINT bookings_no_overlap
      EXCLUDE USING gist (tstzrange(starts_at, ends_at, '[)') WITH &&)
      WHERE (status IN ('PENDING', 'CONFIRMED'));
  END IF;
END $$;

CREATE SEQUENCE IF NOT EXISTS booking_reference_seq START WITH 1;
