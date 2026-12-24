import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/db.js';
import { config } from '../src/config.js';
import { app, resetDb, seedBasics } from './helpers.js';

describe('admin session handling', () => {
  beforeEach(async () => {
    await resetDb();
    await seedBasics();
  });

  it('gives a shop admin a short session and a customer a long one', async () => {
    const email = `admin-${Date.now()}@example.com`;
    await request(app).post('/api/auth/register').send({ name: 'Shop Admin', email, password: 'Password123!' });
    await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });

    const adminLogin = await request(app).post('/api/auth/login').send({ email, password: 'Password123!' });
    // The newest token is the one the login just issued; the register call made a
    // customer session before the account was promoted.
    const adminToken = await prisma.refreshToken.findFirstOrThrow({ where: { user: { email } }, orderBy: { createdAt: 'desc' } });
    const adminHours = (adminToken.expiresAt.getTime() - Date.now()) / 3_600_000;
    expect(adminLogin.status).toBe(200);
    expect(adminHours).toBeLessThanOrEqual(config.ADMIN_SESSION_HOURS + 0.1);
    expect(adminHours).toBeGreaterThan(config.ADMIN_SESSION_HOURS - 1);

    const customerEmail = `customer-${Date.now()}@example.com`;
    await request(app).post('/api/auth/register').send({ name: 'Customer', email: customerEmail, password: 'Password123!' });
    const customerToken = await prisma.refreshToken.findFirstOrThrow({ where: { user: { email: customerEmail } } });
    const customerDays = (customerToken.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(customerDays).toBeGreaterThan(20);
  });

  it('ends every session at once with sign out everywhere', async () => {
    const email = `admin-${Date.now()}@example.com`;
    await request(app).post('/api/auth/register').send({ name: 'Shop Admin', email, password: 'Password123!' });
    await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });

    const first = await request(app).post('/api/auth/login').send({ email, password: 'Password123!' });
    const second = await request(app).post('/api/auth/login').send({ email, password: 'Password123!' });
    const cookieA = (first.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    const cookieB = (second.headers['set-cookie'] as unknown as string[])[0].split(';')[0];

    const out = await request(app).post('/api/auth/logout-all').set('Authorization', `Bearer ${first.body.accessToken}`);
    expect(out.status).toBe(200);
    expect(out.body.revoked).toBeGreaterThanOrEqual(2);

    // Neither browser can refresh any more, so neither can reach the dashboard.
    for (const cookie of [cookieA, cookieB]) {
      const refreshed = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
      expect(refreshed.status).toBe(401);
    }
  });
});

describe('Google sign-in', () => {
  it('says plainly whether Google sign-in is configured', async () => {
    const res = await request(app).get('/api/auth/providers');
    expect(res.status).toBe(200);
    // The test environment has no Google client, so the app must say so rather than
    // offer a button that cannot work.
    expect(res.body).toEqual({ google: false });
  });

  it('refuses to start a Google sign-in when no client is configured', async () => {
    const res = await request(app).get('/api/auth/google');
    expect(res.status).toBe(400);
    expect(String(res.body.error.message)).toContain('not configured');
  });

  it('rejects a callback whose state does not match the cookie', async () => {
    const res = await request(app).get('/api/auth/google/callback?code=abc&state=forged');
    expect(res.status).toBe(400);
  });
});
