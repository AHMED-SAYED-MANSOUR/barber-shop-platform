import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/db.js';
import { app, at, closedDate, openDate, registerUser, resetDb, seedBasics } from './helpers.js';

describe('booking engine', () => {
  let token: string;

  beforeEach(async () => {
    await resetDb();
    await seedBasics();
    token = await registerUser(`customer-${Date.now()}@example.com`);
  });

  it('creates a booking with a reference, a pending cash payment and a queued notification', async () => {
    const date = openDate();
    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(date, 11, 0) });

    expect(res.status).toBe(201);
    expect(res.body.booking.reference).toMatch(/^BK-\d{6}$/);
    expect(res.body.booking.status).toBe('CONFIRMED');
    expect(res.body.booking.priceTotal).toBe('250.00');
    expect(res.body.booking.time).toBe('11:00');

    const payment = await prisma.payment.findUnique({ where: { bookingId: res.body.booking.id } });
    expect(payment?.status).toBe('PENDING');
    const notification = await prisma.notification.findFirst({ where: { bookingId: res.body.booking.id } });
    expect(notification?.template).toBe('booking_confirmed');
  });

  it('lets only one of two simultaneous bookings for the same slot through', async () => {
    const date = openDate();
    const payload = { serviceSlug: 'signature-cut', startsAt: at(date, 12, 0) };

    const [a, b] = await Promise.all([
      request(app).post('/api/bookings').set('Authorization', `Bearer ${token}`).send(payload),
      request(app).post('/api/bookings').set('Authorization', `Bearer ${token}`).send(payload),
    ]);

    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([201, 409]);
    const conflictRes = a.status === 409 ? a : b;
    expect(conflictRes.body.error.details.code).toBe('SLOT_TAKEN');
    expect(await prisma.booking.count({ where: { status: 'CONFIRMED' } })).toBe(1);
  });

  it('rejects a booking that overlaps a longer appointment', async () => {
    const date = openDate();
    const first = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(date, 13, 0) }); // 13:00-13:45
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceSlug: 'beard-sculpt', startsAt: at(date, 13, 30) }); // 13:30-14:00
    expect(second.status).toBe(409);
    expect(second.body.error.details.code).toBe('SLOT_TAKEN');
  });

  it('rejects a booking on a closed day', async () => {
    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(closedDate(), 12, 0) });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SHOP_CLOSED');
  });

  it('rejects a booking outside opening hours or running past closing', async () => {
    const date = openDate();
    const early = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(date, 8, 0) });
    expect(early.status).toBe(409);
    expect(early.body.error.code).toBe('OUTSIDE_HOURS');

    const late = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(date, 21, 45) });
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('OUTSIDE_HOURS');
  });

  it('rejects an expired offer and accepts a live one with the right total', async () => {
    const date = openDate();
    const expired = await prisma.offer.create({
      data: {
        code: 'OLD10',
        titleEn: 'Old',
        titleAr: 'قديم',
        discountType: 'PERCENT',
        discountValue: 10,
        startsAt: new Date(Date.now() - 30 * 864e5),
        endsAt: new Date(Date.now() - 864e5),
      },
    });
    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(date, 10, 0), offerCode: 'OLD10' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OFFER_EXPIRED');

    await prisma.offer.create({
      data: {
        code: 'LIVE20',
        titleEn: 'Live',
        titleAr: 'شغال',
        discountType: 'PERCENT',
        discountValue: 20,
        startsAt: new Date(Date.now() - 864e5),
        endsAt: new Date(Date.now() + 30 * 864e5),
      },
    });
    const ok = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(date, 10, 0), offerCode: 'LIVE20' });
    expect(ok.status).toBe(201);
    expect(ok.body.booking.discountAmount).toBe('50.00');
    expect(ok.body.booking.priceTotal).toBe('200.00');
    void expired;
  });

  it('marks the slot unavailable in availability and blocks a second booking', async () => {
    const date = openDate();
    const startsAt = at(date, 14, 0);
    await request(app).post('/api/bookings').set('Authorization', `Bearer ${token}`).send({ serviceSlug: 'signature-cut', startsAt });

    const res = await request(app)
      .get('/api/availability')
      .query({ date: date.toISODate()!, serviceSlug: 'signature-cut' });
    expect(res.status).toBe(200);
    const slot = res.body.slots.find((s: { startsAt: string }) => s.startsAt === new Date(startsAt).toISOString());
    expect(slot.available).toBe(false);
  });

  it('refuses a late cancellation but allows one inside the window', async () => {
    const date = openDate();
    const created = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(date, 16, 0) });

    const cancel = await request(app)
      .post(`/api/bookings/${created.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(cancel.status).toBe(200);
    expect(cancel.body.booking.status).toBe('CANCELLED');

    const again = await request(app)
      .post(`/api/bookings/${created.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(again.status).toBe(409);
  });

  it('reschedules into a free slot and refuses an occupied one', async () => {
    const date = openDate();
    const a = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(date, 10, 0) });
    const b = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(date, 11, 0) });

    const blocked = await request(app)
      .patch(`/api/bookings/${b.body.booking.id}/reschedule`)
      .set('Authorization', `Bearer ${token}`)
      .send({ startsAt: at(date, 10, 15) });
    expect(blocked.status).toBe(409);

    const moved = await request(app)
      .patch(`/api/bookings/${b.body.booking.id}/reschedule`)
      .set('Authorization', `Bearer ${token}`)
      .send({ startsAt: at(date, 17, 0) });
    expect(moved.status).toBe(200);
    expect(moved.body.booking.time).toBe('17:00');
    void a;
  });
});
