import { DateTime } from 'luxon';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { AppError, badRequest } from '../lib/errors.js';
import { SHOP_TZ, atShopMinutes, parseShopDate } from '../lib/time.js';
import { getSettings } from './settings.js';

export type DayWindow = {
  closed: boolean;
  openMinute: number;
  closeMinute: number;
  breakStartMinute: number | null;
  breakEndMinute: number | null;
  reason?: string | null;
};

/** Schedule exceptions win over the weekly pattern. */
export async function resolveDayWindow(date: DateTime): Promise<DayWindow> {
  const exception = await prisma.scheduleException.findUnique({
    where: { date: new Date(date.toISODate()! + 'T00:00:00.000Z') },
  });

  if (exception) {
    if (exception.isClosed) {
      return { closed: true, openMinute: 0, closeMinute: 0, breakStartMinute: null, breakEndMinute: null, reason: exception.reason };
    }
    const hour = await prisma.businessHour.findUnique({ where: { dayOfWeek: date.weekday % 7 } });
    return {
      closed: false,
      openMinute: exception.openMinute ?? hour?.openMinute ?? 600,
      closeMinute: exception.closeMinute ?? hour?.closeMinute ?? 1320,
      breakStartMinute: null,
      breakEndMinute: null,
      reason: exception.reason,
    };
  }

  const hour = await prisma.businessHour.findUnique({ where: { dayOfWeek: date.weekday % 7 } });
  if (!hour || hour.isClosed) {
    return { closed: true, openMinute: 0, closeMinute: 0, breakStartMinute: null, breakEndMinute: null, reason: null };
  }
  return {
    closed: false,
    openMinute: hour.openMinute,
    closeMinute: hour.closeMinute,
    breakStartMinute: hour.breakStartMinute,
    breakEndMinute: hour.breakEndMinute,
    reason: null,
  };
}

async function activeBookingsForDate(date: DateTime) {
  const dayStart = atShopMinutes(date, 0);
  const dayEnd = atShopMinutes(date.plus({ days: 1 }), 0);
  return prisma.booking.findMany({
    where: { status: { in: ['PENDING', 'CONFIRMED'] }, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } },
    select: { startsAt: true, endsAt: true },
    orderBy: { startsAt: 'asc' },
  });
}

export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart < bEnd && bStart < aEnd;
}

export type Slot = { startsAt: string; label: string; available: boolean };

export async function listSlots(input: { date: string; durationMinutes: number; now?: Date }) {
  const date = parseShopDate(input.date);
  if (!date) throw badRequest('date must be an ISO calendar date (YYYY-MM-DD)');
  const settings = await getSettings();
  const now = input.now ?? new Date();

  const maxDate = DateTime.now().setZone(SHOP_TZ).startOf('day').plus({ days: settings.maxAdvanceDays });
  if (date.startOf('day') > maxDate) throw badRequest(`Bookings open ${settings.maxAdvanceDays} days ahead`);

  const window = await resolveDayWindow(date);
  if (window.closed) return { date: input.date, closed: true, reason: window.reason ?? 'Closed', slots: [] as Slot[] };

  const booked = await activeBookingsForDate(date);
  const buffer = settings.bufferMinutes;
  const earliest = DateTime.fromJSDate(now).plus({ minutes: settings.minLeadTimeMinutes });

  const slots: Slot[] = [];
  for (let minute = window.openMinute; minute + input.durationMinutes <= window.closeMinute; minute += settings.slotIntervalMinutes) {
    const start = atShopMinutes(date, minute);
    const end = atShopMinutes(date, minute + input.durationMinutes);
    const startLocal = DateTime.fromJSDate(start).setZone(SHOP_TZ);
    if (startLocal < earliest) continue;
    if (window.breakStartMinute != null && window.breakEndMinute != null) {
      if (overlaps(minute, minute + input.durationMinutes, window.breakStartMinute, window.breakEndMinute)) continue;
    }
    const clashes = booked.some((b) =>
      overlaps(start.getTime(), end.getTime(), b.startsAt.getTime() - buffer * 60_000, b.endsAt.getTime() + buffer * 60_000),
    );
    slots.push({ startsAt: start.toISOString(), label: startLocal.toFormat('HH:mm'), available: !clashes });
  }

  return { date: input.date, closed: false, reason: null, slots };
}

/**
 * Throws when a proposed appointment breaks a shop rule.
 * The database exclusion constraint is the final word on overlap; this produces the friendly error.
 */
export async function assertBookable(input: { startsAt: Date; durationMinutes: number; now?: Date }) {
  const settings = await getSettings();
  const now = input.now ?? new Date();
  if (Number.isNaN(input.startsAt.getTime())) throw badRequest('startsAt must be a valid ISO date-time');
  if (input.startsAt.getTime() <= now.getTime()) throw badRequest('Pick a time in the future');

  const startLocal = DateTime.fromJSDate(input.startsAt).setZone(SHOP_TZ);
  const leadMinutes = (input.startsAt.getTime() - now.getTime()) / 60_000;
  if (leadMinutes < settings.minLeadTimeMinutes) {
    throw badRequest(`Bookings need at least ${settings.minLeadTimeMinutes} minutes notice`);
  }
  const maxDays = (input.startsAt.getTime() - now.getTime()) / 86_400_000;
  if (maxDays > settings.maxAdvanceDays) throw badRequest(`Bookings open ${settings.maxAdvanceDays} days ahead`);

  const window = await resolveDayWindow(startLocal);
  if (window.closed) throw new AppError(409, 'SHOP_CLOSED', window.reason ?? 'The shop is closed that day');

  const endLocal = startLocal.plus({ minutes: input.durationMinutes });
  const sameDay = endLocal.toISODate() === startLocal.toISODate();
  const startMinute = startLocal.hour * 60 + startLocal.minute;
  const endMinute = sameDay ? endLocal.hour * 60 + endLocal.minute : 24 * 60;

  if (startMinute < window.openMinute) throw new AppError(409, 'OUTSIDE_HOURS', 'That time is before opening');
  if (endMinute > window.closeMinute) throw new AppError(409, 'OUTSIDE_HOURS', 'That service would run past closing time');
  if (window.breakStartMinute != null && window.breakEndMinute != null) {
    if (overlaps(startMinute, endMinute, window.breakStartMinute, window.breakEndMinute)) {
      throw new AppError(409, 'OUTSIDE_HOURS', 'That time falls in the shop break');
    }
  }
  return { startLocal, endLocal };
}
