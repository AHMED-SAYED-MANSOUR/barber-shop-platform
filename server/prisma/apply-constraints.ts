import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { prisma } from '../src/db.js';

const here = dirname(fileURLToPath(import.meta.url));

export async function applyConstraints() {
  const sql = readFileSync(join(here, 'sql/constraints.sql'), 'utf8');
  await prisma.$executeRawUnsafe(sql);
}

if (process.argv[1] && process.argv[1].endsWith('apply-constraints.ts')) {
  applyConstraints()
    .then(() => console.log('[db] constraints applied'))
    .catch((err) => {
      console.error('[db] failed to apply constraints', err);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
