import { DateTime } from 'luxon';
import { prisma } from '../src/db.js';
import { createApp } from '../src/app.js';
import request from 'supertest';

export const app = createApp();
export const TZ = 'Africa/Cairo';

export async function resetDb() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE password_reset_tokens, audit_logs, loyalty_transactions, notifications, payments, bookings, offer_services, offers, gallery_items, schedule_exceptions, business_hours, services, refresh_tokens, users, shop_settings RESTART IDENTITY CASCADE',
  );
}

/** A date far enough ahead, on a day the shop is open, in the shop timezone. */
export function openDate(daysAhead = 3) {
  let d = DateTime.now().setZone(TZ).startOf('day').plus({ days: daysAhead });
  for (let i = 0; i < 10; i += 1) {
    if (d.weekday !== 5) return d; // Friday is closed in the seed
    d = d.plus({ days: 1 });
  }
  return d;
}

export function closedDate() {
  let d = DateTime.now().setZone(TZ).startOf('day').plus({ days: 3 });
  for (let i = 0; i < 10; i += 1) {
    if (d.weekday === 5) return d;
    d = d.plus({ days: 1 });
  }
  return d;
}

export function at(date: DateTime, hour: number, minute = 0) {
  return date.set({ hour, minute, second: 0, millisecond: 0 }).toUTC().toISO()!;
}

export async function registerUser(email: string) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Test Customer', email, password: 'Password123!', phone: '+201000000009' });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.accessToken as string;
}

export async function seedBasics() {
  const { default: _ } = { default: null };
  await prisma.shopSettings.create({
    data: {
      id: 'default',
      name: 'Fade & Blade',
      nameAr: 'فيد آند بليد',
      phone: '+201000000000',
      timezone: TZ,
      slotIntervalMinutes: 15,
      bufferMinutes: 10,
      minLeadTimeMinutes: 60,
      maxAdvanceDays: 45,
      cancellationWindowHours: 12,
    },
  });
  for (let day = 0; day <= 6; day += 1) {
    await prisma.businessHour.create({
      data:
        day === 5
          ? { dayOfWeek: day, isClosed: true, openMinute: 0, closeMinute: 0 }
          : { dayOfWeek: day, isClosed: false, openMinute: 600, closeMinute: 1320 },
    });
  }
  await prisma.service.create({
    data: { slug: 'signature-cut', nameEn: 'Signature cut', nameAr: 'قصّة', durationMinutes: 45, price: 250, category: 'HAIR' },
  });
  await prisma.service.create({
    data: { slug: 'beard-sculpt', nameEn: 'Beard sculpt', nameAr: 'دقن', durationMinutes: 30, price: 150, category: 'BEARD' },
  });
}
