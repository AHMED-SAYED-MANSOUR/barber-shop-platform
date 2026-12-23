import { Router } from 'express';
import { DateTime } from 'luxon';
import { prisma } from '../db.js';
import { asyncHandler } from '../lib/validate.js';
import { SHOP_TZ } from '../lib/time.js';
import { getSettings } from './settings.js';
import { listSlots } from './availability.js';

export const waitRouter = Router();

waitRouter.get(
  '/wait',
  asyncHandler(async (_req, res) => {
    const settings = await getSettings();
    const now = DateTime.now().setZone(SHOP_TZ);

    for (let offset = 0; offset <= 7; offset += 1) {
      const date = now.startOf('day').plus({ days: offset });
      const day = await listSlots({ date: date.toISODate()!, durationMinutes: 30 });
      if (day.closed) continue;
      const free = day.slots.find((s) => s.available);
      if (!free) continue;

      const start = DateTime.fromISO(free.startsAt).setZone(SHOP_TZ);
      const waitMinutes = Math.max(0, Math.round(start.diff(now).as('minutes')));
      const queue = await prisma.booking.count({
        where: { status: { in: ['PENDING', 'CONFIRMED'] }, startsAt: { gte: now.toUTC().toJSDate(), lt: start.toJSDate() } },
      });

      res.json({
        openNow: waitMinutes <= settings.slotIntervalMinutes,
        nextSlotAt: start.toISO(),
        nextSlotLabel: start.setLocale('en-GB').toFormat('HH:mm'),
        nextSlotDate: start.toISODate(),
        waitMinutes,
        queue,
        currency: settings.currency,
        slotIntervalMinutes: settings.slotIntervalMinutes,
      });
      return;
    }

    res.json({ openNow: false, nextSlotAt: null, nextSlotLabel: null, nextSlotDate: null, waitMinutes: null, queue: 0 });
  }),
);
