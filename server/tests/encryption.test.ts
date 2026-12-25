import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app, at, openDate, resetDb, seedBasics, registerUser } from './helpers.js';
import { prisma } from '../src/db.js';
import { blindIndex, CIPHER_PREFIX, decryptField, encryptField } from '../src/lib/field-crypto.js';
import { sealExistingPii } from '../src/lib/pii-backfill.js';

const PHONE = '+201000000009'; // the number registerUser signs up with

beforeAll(async () => {
  await resetDb();
  await seedBasics();
});

describe('field encryption', () => {
  it('seals and opens a value, and leaves a sealed value alone', () => {
    const sealed = encryptField(PHONE)!;
    expect(sealed.startsWith(CIPHER_PREFIX)).toBe(true);
    expect(sealed).not.toContain(PHONE);
    expect(decryptField(sealed)).toBe(PHONE);
    expect(encryptField(sealed)).toBe(sealed);
  });

  it('gives the same blind index for the same number written differently', () => {
    expect(blindIndex('+20 100 000 0123')).toBe(blindIndex('+201000000123'));
    expect(blindIndex('+201000000123')).not.toContain('201000000123');
  });

  it('stores a sign-up phone number sealed and returns it in the clear over the API', async () => {
    const email = `sealed-${Date.now()}@example.com`;
    const token = await registerUser(email);

    const stored = await prisma.$queryRaw<{ phone: string; phoneIndex: string | null }[]>`
      SELECT phone, "phoneIndex" FROM users WHERE email = ${email}`;
    expect(stored[0].phone.startsWith(CIPHER_PREFIX)).toBe(true);
    expect(stored[0].phone).not.toContain(PHONE);
    expect(stored[0].phoneIndex).toBe(blindIndex(PHONE));

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.phone).toBe(PHONE);
  });

  it('still finds a customer by phone number through the blind index', async () => {
    const email = `findme-${Date.now()}@example.com`;
    await registerUser(email);
    const adminEmail = `admin-${Date.now()}@example.com`;
    await request(app).post('/api/auth/register').send({ name: 'Shop Admin', email: adminEmail, password: 'Password123!' });
    await prisma.user.update({ where: { email: adminEmail }, data: { role: 'ADMIN' } });
    const login = await request(app).post('/api/auth/login').send({ email: adminEmail, password: 'Password123!' });
    expect(login.status).toBe(200);
    const adminToken = login.body.accessToken as string;

    const found = await request(app)
      .get(`/api/admin/customers?q=${encodeURIComponent('+20 100 000 0009')}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(found.status).toBe(200);
    expect(found.body.customers.some((c: { email: string }) => c.email === email)).toBe(true);
  });

  it('seals booking phone and notes, and serves them in the clear', async () => {
    const email = `booking-${Date.now()}@example.com`;
    const token = await registerUser(email);
    const booking = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceSlug: 'signature-cut', startsAt: at(openDate(), 11, 0), customerName: 'Sealed Customer', customerPhone: '+201000000777', notes: 'Prefers a quiet chair' });
    expect([200, 201]).toContain(booking.status);
    const id = booking.body.booking.id;

    const stored = await prisma.$queryRaw<{ customerPhone: string; notes: string | null }[]>`
      SELECT "customerPhone", notes FROM bookings WHERE id = ${id}::uuid`;
    expect(stored[0].customerPhone.startsWith(CIPHER_PREFIX)).toBe(true);
    expect(stored[0].notes!.startsWith(CIPHER_PREFIX)).toBe(true);
    expect(stored[0].notes).not.toContain('quiet chair');

    const read = await request(app).get(`/api/bookings/${id}`).set('Authorization', `Bearer ${token}`);
    expect(read.body.booking.customerPhone).toBe('+201000000777');
    expect(read.body.booking.notes).toBe('Prefers a quiet chair');
  });

  it('seals rows that were written before the key existed', async () => {
    const email = `legacy-${Date.now()}@example.com`;
    await prisma.$executeRaw`INSERT INTO users (id, name, email, phone, "passwordHash", role, "loyaltyPoints", "isActive", "createdAt", "updatedAt")
      VALUES (gen_random_uuid(), 'Legacy Row', ${email}, '+201000000321', 'x', 'CUSTOMER', 0, true, now(), now())`;
    const before = await prisma.$queryRaw<{ phone: string }[]>`SELECT phone FROM users WHERE email = ${email}`;
    expect(before[0].phone).toBe('+201000000321');

    const result = await sealExistingPii();
    expect(result.users).toBeGreaterThan(0);

    const after = await prisma.$queryRaw<{ phone: string; phoneIndex: string | null }[]>`
      SELECT phone, "phoneIndex" FROM users WHERE email = ${email}`;
    expect(after[0].phone.startsWith(CIPHER_PREFIX)).toBe(true);
    expect(after[0].phoneIndex).toBe(blindIndex('+201000000321'));
  });
});
