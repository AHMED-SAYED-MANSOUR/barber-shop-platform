import { prisma } from '../db.js';
import { CIPHER_PREFIX, blindIndex, fieldEncryptionEnabled } from './field-crypto.js';

/**
 * Rows written before FIELD_ENCRYPTION_KEY existed are still plain text. This
 * seals them once at boot. It is idempotent and cheap: every query filters on
 * "not sealed yet", so a clean database does no work.
 */
export async function sealExistingPii() {
  if (!fieldEncryptionEnabled()) return { skipped: true as const, users: 0, bookings: 0, queue: 0 };
  const notSealed = `${CIPHER_PREFIX}%`;

  const users = await prisma.$queryRaw<{ id: string; phone: string | null }[]>`
    SELECT id, phone FROM users WHERE phone IS NOT NULL AND phone NOT LIKE ${notSealed}`;
  for (const row of users) {
    await prisma.user.update({ where: { id: row.id }, data: { phone: row.phone, phoneIndex: blindIndex(row.phone) } });
  }

  const bookings = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM bookings
    WHERE "customerPhone" NOT LIKE ${notSealed}
       OR (notes IS NOT NULL AND notes NOT LIKE ${notSealed})`;
  for (const row of bookings) {
    const current = await prisma.$queryRaw<{ customerPhone: string; notes: string | null }[]>`
      SELECT "customerPhone", notes FROM bookings WHERE id = ${row.id}::uuid`;
    const b = current[0];
    if (!b) continue;
    await prisma.booking.update({ where: { id: row.id }, data: { customerPhone: b.customerPhone, notes: b.notes } });
  }

  const queue = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM queue_entries
    WHERE (phone IS NOT NULL AND phone NOT LIKE ${notSealed})
       OR (note IS NOT NULL AND note NOT LIKE ${notSealed})`;
  for (const row of queue) {
    const current = await prisma.$queryRaw<{ phone: string | null; note: string | null }[]>`
      SELECT phone, note FROM queue_entries WHERE id = ${row.id}::uuid`;
    const q = current[0];
    if (!q) continue;
    await prisma.queueEntry.update({ where: { id: row.id }, data: { phone: q.phone, note: q.note } });
  }

  return { skipped: false as const, users: users.length, bookings: bookings.length, queue: queue.length };
}
