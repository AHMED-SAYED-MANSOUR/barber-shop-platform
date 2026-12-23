import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/db.js';
import { app, at, openDate, registerUser, resetDb, seedBasics } from './helpers.js';

async function makeOffer(code: string, discountType: 'PERCENT' | 'FIXED', discountValue: number) {
  return prisma.offer.create({
    data: {
      code,
      titleEn: code === 'FIRST20' ? '20% off your first visit' : '50 EGP off cut + beard',
      titleAr: code,
      descriptionEn: 'Test offer',
      discountType,
      discountValue,
      startsAt: new Date(Date.now() - 86_400_000),
      endsAt: new Date(Date.now() + 30 * 86_400_000),
      isActive: true,
      appliesToAllServices: true,
    },
  });
}

describe('checkout pricing and booking limits', () => {
  let token: string;

  beforeEach(async () => {
    await resetDb();
    await seedBasics();
    token = await registerUser(`checkout-${Date.now()}@example.com`);
  });

  it('quotes the visit with the offer already taken off', async () => {
    await makeOffer('FIRST20', 'PERCENT', 20);
    const res = await request(app).get('/api/quote?serviceSlug=signature-cut&offerCode=FIRST20').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.original).toBe('250.00');
    expect(res.body.offer.code).toBe('FIRST20');
    expect(res.body.offer.discount).toBe('50.00');
    expect(res.body.total).toBe('200.00');
  });

  it('explains a bad code instead of failing the checkout', async () => {
    const res = await request(app).get('/api/quote?serviceSlug=signature-cut&offerCode=NOPE').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.offer).toBeNull();
    expect(res.body.offerError).toMatch(/not valid/i);
    expect(res.body.total).toBe('250.00');
  });

  it('charges exactly the quoted total when the booking is made', async () => {
    await makeOffer('FIRST20', 'PERCENT', 20);
    const quote = await request(app).get('/api/quote?serviceSlug=signature-cut&offerCode=FIRST20').set('Authorization', `Bearer ${token}`);
    const created = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(openDate(2), 11, 0), offerCode: 'FIRST20' });

    expect(created.status).toBe(201);
    expect(created.body.booking.priceTotal).toBe(quote.body.total);
    expect(created.body.booking.discountAmount).toBe('50.00');
  });

  it('stops a customer holding more upcoming bookings than the limit', async () => {
    const first = await request(app).post('/api/bookings').set('Authorization', `Bearer ${token}`).send({ serviceSlug: 'signature-cut', startsAt: at(openDate(2), 12, 0) });
    expect(first.status).toBe(201);
    const second = await request(app).post('/api/bookings').set('Authorization', `Bearer ${token}`).send({ serviceSlug: 'signature-cut', startsAt: at(openDate(3), 14, 0) });
    expect(second.status).toBe(201);

    const third = await request(app).post('/api/bookings').set('Authorization', `Bearer ${token}`).send({ serviceSlug: 'signature-cut', startsAt: at(openDate(4), 16, 0) });
    expect(third.status).toBe(409);
    expect(third.body.error.code).toBe('BOOKING_LIMIT');
    expect(third.body.error.message).toContain('You already hold 2 upcoming bookings and the limit is 2');
    expect(await prisma.booking.count()).toBe(2);
  });

  it('lets the customer book again once a booking is cancelled', async () => {
    const first = await request(app).post('/api/bookings').set('Authorization', `Bearer ${token}`).send({ serviceSlug: 'signature-cut', startsAt: at(openDate(2), 11, 0) });
    await request(app).post('/api/bookings').set('Authorization', `Bearer ${token}`).send({ serviceSlug: 'signature-cut', startsAt: at(openDate(3), 15, 0) });
    const blocked = await request(app).post('/api/bookings').set('Authorization', `Bearer ${token}`).send({ serviceSlug: 'signature-cut', startsAt: at(openDate(4), 17, 0) });
    expect(blocked.status).toBe(409);

    await request(app).post(`/api/bookings/${first.body.booking.id}/cancel`).set('Authorization', `Bearer ${token}`).send({});
    const after = await request(app).post('/api/bookings').set('Authorization', `Bearer ${token}`).send({ serviceSlug: 'signature-cut', startsAt: at(openDate(4), 17, 0) });
    expect(after.status).toBe(201);
  });
});
