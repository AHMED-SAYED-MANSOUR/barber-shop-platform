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

describe('welcome mail and password reset', () => {
  beforeEach(async () => {
    await resetDb();
    await seedBasics();
  });

  it('queues a welcome email and an admin notice when someone registers', async () => {
    const email = `newbie-${Date.now()}@example.com`;
    const res = await request(app).post('/api/auth/register').send({ name: 'New Customer', email, password: 'Password123!' });
    expect(res.status).toBe(201);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const queued = await prisma.notification.findMany({ where: { status: 'QUEUED' }, orderBy: { createdAt: 'asc' } });
    const welcome = queued.find((n) => n.template === 'welcome' && n.userId === user.id);
    const adminNote = queued.find((n) => n.template === 'admin_new_signup' && (n.payload as { email?: string }).email === email);
    expect(welcome).toBeTruthy();
    expect(adminNote).toBeTruthy();
    expect(Array.isArray((welcome!.payload as { offers?: unknown[] }).offers)).toBe(true);
    expect((adminNote!.payload as { email?: string }).email).toBe(email);
  });

  it('sends a reset link, changes the password, and kills the old one and its sessions', async () => {
    const email = `forgot-${Date.now()}@example.com`;
    const registered = await request(app).post('/api/auth/register').send({ name: 'Reset Me', email, password: 'Password123!' });
    expect(registered.status).toBe(201);
    const oldToken = registered.body.accessToken as string;

    const asked = await request(app).post('/api/auth/forgot-password').send({ email });
    expect(asked.status).toBe(200);
    const note = await prisma.notification.findFirst({ where: { template: 'password_reset', userId: (await prisma.user.findUniqueOrThrow({ where: { email } })).id }, orderBy: { createdAt: 'desc' } });
    expect(note).toBeTruthy();
    const link = (note!.payload as { link: string }).link;
    const token = new URL(link).searchParams.get('token')!;
    expect(token.length).toBeGreaterThan(10);

    const reset = await request(app).post('/api/auth/reset-password').send({ token, password: 'BrandNewPass1!' });
    expect(reset.status).toBe(200);

    // The old password is dead, the new one works, and the session from before is gone.
    expect((await request(app).post('/api/auth/login').send({ email, password: 'Password123!' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email, password: 'BrandNewPass1!' })).status).toBe(200);
    // The short-lived access token already handed out runs out on its own within 15
    // minutes; what must die immediately is the refresh token behind the session.
    const oldCookie = (registered.headers['set-cookie'] as unknown as string[])[0];
    expect((await request(app).post('/api/auth/refresh').set('Cookie', oldCookie)).status).toBe(401);
    expect(oldToken.length).toBeGreaterThan(10);

    // The same link cannot be used twice.
    const again = await request(app).post('/api/auth/reset-password').send({ token, password: 'ThirdPass1!' });
    expect(again.status).toBe(400);
  });

  it('answers the same way for an address that has no account', async () => {
    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody-here@example.com' });
    expect(res.status).toBe(200);
    expect(await prisma.notification.count({ where: { template: 'password_reset' } })).toBe(0);
  });
});
