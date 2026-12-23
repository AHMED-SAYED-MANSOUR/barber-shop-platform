#!/usr/bin/env node
// Starts a throwaway PostgreSQL for local development when the machine has no server.
// Uses `embedded-postgres` (real Postgres binaries, no root, no Docker).
// Install it once: npm i -D embedded-postgres --prefix .
import { spawn } from 'node:child_process';

const port = process.env.PG_PORT ?? '55432';
const action = process.argv[2] ?? 'start';

let EmbeddedPostgres;
try {
  ({ default: EmbeddedPostgres } = await import('embedded-postgres'));
} catch {
  console.error('embedded-postgres is not installed. Run: npm i -D embedded-postgres');
  console.error(`Or point DATABASE_URL at any PostgreSQL 14+ server, e.g. postgresql://user:pass@127.0.0.1:5432/barber`);
  process.exit(1);
}

const pg = new EmbeddedPostgres({
  databaseDir: './.pgdata',
  user: 'postgres',
  password: 'postgres',
  port: Number(port),
  persistent: true,
});

if (action === 'stop') {
  await pg.stop();
  console.log('[db] stopped');
  process.exit(0);
}

await pg.initialise();
await pg.start();
try {
  await pg.createDatabase('barber');
} catch {
  /* already exists */
}
console.log(`[db] PostgreSQL on 127.0.0.1:${port}, database "barber"`);
console.log(`[db] DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:${port}/barber?schema=public"`);

const keepAlive = spawn('sleep', ['infinity'], { stdio: 'ignore' });
process.on('SIGINT', async () => { keepAlive.kill(); await pg.stop(); process.exit(0); });
