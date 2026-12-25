import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/db.js';
import { app, at, openDate, registerUser, resetDb, seedBasics } from './helpers.js';

const adminEmail = () => `admin-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;

/** Register a user, promote it to ADMIN in the database, then sign in again. */
async function makeAdmin() {
  const email = adminEmail();
  await request(app).post('/api/auth/register').send({ name: 'Shop Admin', email, password: 'Password123!', phone: '+201000000010' });
  await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'Password123!' });
  expect(login.status).toBe(200);
  return login.body.accessToken as string;
}

describe('admin endpoints', () => {
  let adminToken: string;
  let customerToken: string;

  beforeEach(async () => {
    await resetDb();
    await seedBasics();
    adminToken = await makeAdmin();
    customerToken = await registerUser(`customer-${Date.now()}@example.com`);
  });

  it('rejects a request with no token', async () => {
    const res = await request(app).get('/api/admin/overview');
    expect(res.status).toBe(401);
  });

  it('rejects a signed-in customer, not just an anonymous caller', async () => {
    const res = await request(app).get('/api/admin/overview').set('Authorization', `Bearer ${customerToken}`);
    expect(res.status).toBe(403);
  });

  it('serves real overview numbers to an admin, computed from the bookings on file', async () => {
    const created = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(openDate(2), 11, 0) });
    expect(created.status).toBe(201);

    const res = await request(app).get('/api/admin/overview?days=30').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.totals.bookings).toBe(1);
    // Takings count visits whose time has already come, so a booking later this week
    // is in the calendar and the upcoming count but not yet in revenue.
    expect(res.body.totals.upcoming).toBe(1);
    expect(res.body.totals.delivered).toBe(0);
    expect(Number(res.body.totals.revenue)).toBe(0);
    expect(res.body.byStatus).toEqual([{ status: 'CONFIRMED', count: 1 }]);
    const queued = await prisma.notification.count({ where: { status: 'QUEUED', template: 'booking_confirmed' } });
    expect(queued).toBe(1);
  });

  it('changes a booking status and refuses to set the same status twice', async () => {
    const created = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ serviceSlug: 'beard-sculpt', startsAt: at(openDate(3), 13, 0) });
    const id = created.body.booking.id as string;

    const cancelled = await request(app)
      .patch(`/api/admin/bookings/${id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CANCELLED' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.booking.status).toBe('CANCELLED');

    const again = await request(app)
      .patch(`/api/admin/bookings/${id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CANCELLED' });
    expect(again.status).toBe(409);

    const invalid = await request(app)
      .patch(`/api/admin/bookings/${id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SOMETHING_ELSE' });
    expect(invalid.status).toBe(400);
  });

  it('lets an admin mark a queued notification sent, and blocks a customer from doing it', async () => {
    await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(openDate(4), 15, 0) });
    const note = await prisma.notification.findFirstOrThrow({ where: { status: 'QUEUED' } });

    const denied = await request(app)
      .patch(`/api/admin/notifications/${note.id}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ status: 'SENT' });
    expect(denied.status).toBe(403);

    const res = await request(app)
      .patch(`/api/admin/notifications/${note.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SENT' });
    expect(res.status).toBe(200);
    const after = await prisma.notification.findUniqueOrThrow({ where: { id: note.id } });
    expect(after.status).toBe('SENT');
    expect(after.sentAt).not.toBeNull();
  });

  it('does not send anything when no mail provider is configured, and says why', async () => {
    await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(openDate(5), 17, 0) });

    const res = await request(app).post('/api/admin/notifications/drain').set('Authorization', `Bearer ${adminToken}`).send({});
    expect(res.status).toBe(200);
    expect(res.body.attempted).toBe(0);
    expect(String(res.body.reason ?? '')).toContain('RESEND_API_KEY');
    const stillQueued = await prisma.notification.count({ where: { status: 'QUEUED', template: 'booking_confirmed' } });
    expect(stillQueued).toBe(1);
  });

  it('deletes a customer who holds no bookings, and kills the session with it', async () => {
    const email = `throwaway-${Date.now()}@example.com`;
    const token = await registerUser(email);
    const customer = await prisma.user.findUniqueOrThrow({ where: { email } });

    const res = await request(app).delete(`/api/admin/customers/${customer.id}`).set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(204);

    expect(await prisma.user.findUnique({ where: { id: customer.id } })).toBeNull();
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(401);
  });

  it('refuses to delete a customer with booking history on file', async () => {
    const email = `keeps-${Date.now()}@example.com`;
    const token = await registerUser(email);
    await request(app).post('/api/bookings').set('Authorization', `Bearer ${token}`).send({ serviceSlug: 'signature-cut', startsAt: at(openDate(3), 12, 0) });
    const customer = await prisma.user.findUniqueOrThrow({ where: { email } });

    const res = await request(app).delete(`/api/admin/customers/${customer.id}`).set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toContain('bookings on file');
    expect(await prisma.user.findUnique({ where: { id: customer.id } })).not.toBeNull();
  });

  it('does not let a customer delete another account', async () => {
    const email = `victim-${Date.now()}@example.com`;
    await registerUser(email);
    const target = await prisma.user.findUniqueOrThrow({ where: { email } });
    const res = await request(app).delete(`/api/admin/customers/${target.id}`).set('Authorization', `Bearer ${customerToken}`);
    expect(res.status).toBe(403);
    expect(await prisma.user.findUnique({ where: { id: target.id } })).not.toBeNull();
  });

  it('blocks a customer from the gallery and services admin routes', async () => {
    for (const path of ['/api/admin/gallery', '/api/admin/services', '/api/admin/payments', '/api/admin/customers', '/api/admin/calendar?month=2026-12']) {
      const res = await request(app).get(path).set('Authorization', `Bearer ${customerToken}`);
      expect(res.status).toBe(403);
    }
  });
});
