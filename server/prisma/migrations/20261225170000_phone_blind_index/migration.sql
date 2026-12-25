-- Blind index for the encrypted phone number: an exact-match lookup key.
ALTER TABLE "users" ADD COLUMN "phoneIndex" TEXT;
CREATE INDEX "users_phoneIndex_idx" ON "users"("phoneIndex");
