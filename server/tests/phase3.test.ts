import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/db.js';
import { app, at, openDate, registerUser, resetDb, seedBasics } from './helpers.js';

async function makeAdmin() {
  const email = `admin-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
  await request(app).post('/api/auth/register').send({ name: 'Shop Admin', email, password: 'Password123!', phone: '+201000000011' });
  await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'Password123!' });
  return login.body.accessToken as string;
}

describe('reviews with moderation', () => {
  let adminToken: string;
  let customerToken: string;

  beforeEach(async () => {
    await resetDb();
    await seedBasics();
    adminToken = await makeAdmin();
    customerToken = await registerUser(`reviewer-${Date.now()}@example.com`);
  });

  it('keeps a new review off the public page until an admin approves it', async () => {
    const created = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ rating: 5, comment: 'Cleanest fade in Nasr City.' });
    expect(created.status).toBe(201);
    expect(created.body.review.status).toBe('PENDING');

    const before = await request(app).get('/api/reviews');
    expect(before.body.reviews).toHaveLength(0);
    expect(before.body.summary.count).toBe(0);

    const approved = await request(app)
      .patch(`/api/admin/reviews/${created.body.review.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });
    expect(approved.status).toBe(200);

    const after = await request(app).get('/api/reviews');
    expect(after.body.reviews).toHaveLength(1);
    expect(after.body.summary).toEqual({ count: 1, average: 5 });
  });

  it('refuses a review on a visit that is not finished, and a second review of the same visit', async () => {
    const booking = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(openDate(2), 12, 0) });
    const bookingId = booking.body.booking.id as string;

    const early = await request(app).post('/api/reviews').set('Authorization', `Bearer ${customerToken}`).send({ rating: 4, bookingId });
    expect(early.status).toBe(400);

    await prisma.booking.update({ where: { id: bookingId }, data: { status: 'COMPLETED' } });
    const first = await request(app).post('/api/reviews').set('Authorization', `Bearer ${customerToken}`).send({ rating: 4, bookingId });
    expect(first.status).toBe(201);

    const second = await request(app).post('/api/reviews').set('Authorization', `Bearer ${customerToken}`).send({ rating: 3, bookingId });
    expect(second.status).toBe(409);
  });

  it('does not let a customer moderate reviews', async () => {
    const created = await request(app).post('/api/reviews').set('Authorization', `Bearer ${customerToken}`).send({ rating: 5 });
    const res = await request(app)
      .patch(`/api/admin/reviews/${created.body.review.id}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ status: 'APPROVED' });
    expect(res.status).toBe(403);
  });
});

describe('walk-in queue', () => {
  let adminToken: string;

  beforeEach(async () => {
    await resetDb();
    await seedBasics();
    adminToken = await makeAdmin();
  });

  it('takes a ticket, moves it through the chair, and keeps the public view honest', async () => {
    const joined = await request(app).post('/api/queue/join').send({ name: 'Mona Adel' });
    expect(joined.status).toBe(201);
    expect(joined.body.entry.ticket).toBe(1);
    expect(joined.body.position).toBe(0);

    const second = await request(app).post('/api/queue/join').send({ name: 'Tarek Sami' });
    expect(second.body.entry.ticket).toBe(2);

    let snap = await request(app).get('/api/queue');
    expect(snap.body.waitingCount).toBe(2);
    expect(snap.body.queue[1].ahead).toBe(1);
    expect(snap.body.queue[1].estimatedMinutes).toBeGreaterThan(0);

    const first = await prisma.queueEntry.findFirstOrThrow({ where: { ticket: 1 } });
    expect((await request(app).post(`/api/admin/queue/${first.id}/start`).set('Authorization', `Bearer ${adminToken}`)).body.entry.status).toBe('IN_SERVICE');

    const secondEntry = await prisma.queueEntry.findFirstOrThrow({ where: { ticket: 2 } });
    const blocked = await request(app).post(`/api/admin/queue/${secondEntry.id}/start`).set('Authorization', `Bearer ${adminToken}`);
    expect(blocked.status).toBe(409);

    await request(app).post(`/api/admin/queue/${first.id}/done`).set('Authorization', `Bearer ${adminToken}`);
    snap = await request(app).get('/api/queue');
    expect(snap.body.waitingCount).toBe(1);
    expect(snap.body.doneToday).toBe(1);
    expect(snap.body.nowServing).toBeNull();
  });

  it('refuses an impossible move and keeps the desk behind a login', async () => {
    await request(app).post('/api/queue/join').send({ name: 'Hoda Fathy' });
    const entry = await prisma.queueEntry.findFirstOrThrow();
    const skip = await request(app).post(`/api/admin/queue/${entry.id}/done`).set('Authorization', `Bearer ${adminToken}`);
    expect(skip.status).toBe(409);
    const anonymous = await request(app).post(`/api/admin/queue/${entry.id}/call`);
    expect(anonymous.status).toBe(401);
  });
});

describe('loyalty', () => {
  let customerToken: string;
  let userId: string;

  beforeEach(async () => {
    await resetDb();
    await seedBasics();
    customerToken = await registerUser(`loyal-${Date.now()}@example.com`);
    const user = await prisma.user.findFirstOrThrow({ where: { role: 'CUSTOMER' } });
    userId = user.id;
  });

  it('spends points at booking time and records the redemption', async () => {
    await prisma.user.update({ where: { id: userId }, data: { loyaltyPoints: 100 } });

    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(openDate(2), 14, 0), redeemPoints: 40 });

    expect(res.status).toBe(201);
    // 250 EGP cut, 40 points at 0.25 EGP each = 10 EGP off.
    expect(res.body.booking.priceTotal).toBe('240.00');
    expect(res.body.booking.discountAmount).toBe('10.00');

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.loyaltyPoints).toBe(60);
    const tx = await prisma.loyaltyTransaction.findFirstOrThrow({ where: { userId, reason: 'REDEMPTION' } });
    expect(tx.points).toBe(-40);

    const loyalty = await request(app).get('/api/loyalty').set('Authorization', `Bearer ${customerToken}`);
    expect(loyalty.body.points).toBe(60);
    expect(loyalty.body.history[0].points).toBe(-40);
  });

  it('refuses to spend more points than the customer has', async () => {
    await prisma.user.update({ where: { id: userId }, data: { loyaltyPoints: 10 } });
    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(openDate(2), 15, 0), redeemPoints: 40 });
    expect(res.status).toBe(400);
    expect(await prisma.booking.count()).toBe(0);
  });
});

describe('appointment suggestions', () => {
  beforeEach(async () => {
    await resetDb();
    await seedBasics();
  });

  it('offers real openings from the calendar, not invented ones', async () => {
    const res = await request(app).get('/api/suggestions?serviceSlug=signature-cut');
    expect(res.status).toBe(200);
    expect(res.body.nextOpenings.length).toBeGreaterThan(0);
    expect(res.body.basedOn.daysScanned).toBe(14);

    for (const opening of res.body.nextOpenings) {
      const slot = await request(app).get(`/api/availability?date=${opening.date}&serviceSlug=signature-cut`);
      const match = slot.body.slots.find((s: { startsAt: string }) => s.startsAt === opening.startsAt);
      expect(match, `${opening.date} ${opening.label} should be an available slot`).toBeTruthy();
      expect(match.available).toBe(true);
    }
  });

  it('drops an opening as soon as it is booked', async () => {
    const first = await request(app).get('/api/suggestions?serviceSlug=signature-cut');
    const target = first.body.nextOpenings[0];
    const token = await registerUser(`sug-${Date.now()}@example.com`);
    const booking = await request(app).post('/api/bookings').set('Authorization', `Bearer ${token}`).send({ serviceSlug: 'signature-cut', startsAt: target.startsAt });
    expect(booking.status).toBe(201);

    const after = await request(app).get('/api/suggestions?serviceSlug=signature-cut');
    const stillThere = after.body.nextOpenings.some((o: { startsAt: string }) => o.startsAt === target.startsAt);
    expect(stillThere).toBe(false);
  });
});
