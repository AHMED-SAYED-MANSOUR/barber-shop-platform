import { Router } from 'express';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { prisma } from '../db.js';
import { asyncHandler, validate } from '../lib/validate.js';
import { notFound } from '../lib/errors.js';
import { SHOP_TZ } from '../lib/time.js';
import { listSlots, resolveDayWindow } from './availability.js';

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const suggestionsRouter = Router();

/**
 * Suggest times from the real calendar: the next openings that actually exist for
 * this service, plus the quietest stretch of the coming week measured from the
 * bookings already on the books. Nothing here is invented when the shop is full.
 */
suggestionsRouter.get(
  '/',
  validate(z.object({ serviceSlug: z.string().optional(), serviceId: z.string().uuid().optional() }), 'query'),
  asyncHandler(async (req, res) => {
    const { serviceSlug, serviceId } = req.query as unknown as { serviceSlug?: string; serviceId?: string };
    const service = await prisma.service.findFirst({ where: serviceId ? { id: serviceId } : { slug: serviceSlug ?? 'signature-cut' } });
    if (!service) throw notFound('Service not found');

    const today = DateTime.now().setZone(SHOP_TZ).startOf('day');
    const next: { date: string; label: string; startsAt: string; dayLabel: string }[] = [];

    for (let offset = 0; offset < 10 && next.length < 3; offset += 1) {
      const day = today.plus({ days: offset });
      const dayWindow = await resolveDayWindow(day);
      if (dayWindow.closed) continue;
      const slots = await listSlots({ date: day.toISODate()!, durationMinutes: service.durationMinutes });
      const free = slots.slots.filter((s) => s.available);
      for (const slot of free) {
        if (next.length >= 3) break;
        next.push({
          date: day.toISODate()!,
          dayLabel: offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : day.toFormat('ccc d LLL'),
          label: slot.label,
          startsAt: slot.startsAt,
        });
      }
    }

    // How busy each weekday hour is, from bookings already in the system.
    const from = today.toUTC().toJSDate();
    const to = today.plus({ days: 14 }).toUTC().toJSDate();
    const booked = await prisma.booking.findMany({
      where: { startsAt: { gte: from, lte: to }, status: { in: ['CONFIRMED', 'COMPLETED'] } },
      select: { startsAt: true },
    });
    const buckets = new Map<string, { weekday: number; hour: number; count: number }>();
    for (const b of booked) {
      const local = DateTime.fromJSDate(b.startsAt, { zone: SHOP_TZ });
      const hour = Math.floor(local.hour / 2) * 2;
      const key = `${local.weekday}-${hour}`;
      const current = buckets.get(key) ?? { weekday: local.weekday, hour, count: 0 };
      current.count += 1;
      buckets.set(key, current);
    }
    const ranked = [...buckets.values()].sort((a, b) => a.count - b.count);
    const quietest = ranked[0] ?? null;

    res.json({
      service: { id: service.id, slug: service.slug, name: service.nameEn, durationMinutes: service.durationMinutes, price: service.price.toFixed(2) },
      nextOpenings: next,
      quietestWindow: quietest
        ? {
            weekday: WEEKDAY_NAMES[quietest.weekday % 7],
            fromHour: quietest.hour,
            toHour: quietest.hour + 2,
            bookings: quietest.count,
          }
        : null,
      basedOn: { bookingsConsidered: booked.length, daysScanned: 14 },
    });
  }),
);
