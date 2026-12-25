import { createApp } from './app.js';
import { config } from './config.js';
import { prisma } from './db.js';
import { drainNotifications } from './modules/notifications.js';
import { mailerConfigured } from './lib/mail.js';
import { fieldEncryptionEnabled } from './lib/field-crypto.js';
import { sealExistingPii } from './lib/pii-backfill.js';

const app = createApp();
const server = app.listen(config.PORT, () => {
  console.log(`[api] listening on http://localhost:${config.PORT} (${config.NODE_ENV})`);
});

if (fieldEncryptionEnabled()) {
  void sealExistingPii()
    .then((r) => {
      if (!r.skipped && r.users + r.bookings + r.queue > 0) console.log('[crypto] sealed existing rows', JSON.stringify(r));
    })
    .catch((err) => console.error('[crypto] could not seal existing rows', err instanceof Error ? err.message : err));
} else {
  console.warn('[crypto] FIELD_ENCRYPTION_KEY is not set: phone numbers and notes are stored in plain text');
}

// The outbox is drained on a timer so a booking confirmation leaves the shop
// without anyone pressing anything. Each run is small and idempotent.
if (mailerConfigured()) {
  const everyMs = 2 * 60 * 1000;
  const tick = async () => {
    try {
      const result = await drainNotifications(25);
      if (result.attempted > 0) console.log('[mail] drain', JSON.stringify(result));
    } catch (err) {
      console.error('[mail] drain failed', err instanceof Error ? err.message : err);
    }
  };
  setTimeout(tick, 20 * 1000);
  setInterval(tick, everyMs).unref();
  console.log('[mail] outbox worker armed (every 2 minutes)');
} else {
  console.log('[mail] RESEND_API_KEY not set, outbox worker idle');
}

async function shutdown(signal: string) {
  console.log(`[api] ${signal} received, shutting down`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
