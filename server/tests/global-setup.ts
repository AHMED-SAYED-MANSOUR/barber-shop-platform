import { execSync } from 'node:child_process';

export default async function setup() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL must point at a PostgreSQL database for tests (see README)');
  process.env.NODE_ENV = 'test';
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: process.env });
  execSync('npx tsx prisma/apply-constraints.ts', { stdio: 'inherit', env: process.env });
}
