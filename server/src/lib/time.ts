import { DateTime } from 'luxon';
import { config } from '../config.js';

export const SHOP_TZ = config.SHOP_TZ;

/** Parse an ISO date (YYYY-MM-DD) as a calendar date in the shop timezone. */
export function parseShopDate(value: string) {
  const dt = DateTime.fromISO(value, { zone: SHOP_TZ });
  if (!dt.isValid) return null;
  return dt.startOf('day');
}

/** Build a UTC Date from a shop-local calendar date plus minutes from midnight. */
export function atShopMinutes(date: DateTime, minutes: number) {
  return date.startOf('day').plus({ minutes }).toUTC().toJSDate();
}

export function shopDateOf(instant: Date) {
  return DateTime.fromJSDate(instant, { zone: 'utc' }).setZone(SHOP_TZ);
}

export function toIsoDate(instant: Date) {
  return shopDateOf(instant).toISODate()!;
}

export function minutesOfDay(instant: Date) {
  const local = shopDateOf(instant);
  return local.hour * 60 + local.minute;
}

export function formatSlotLabel(instant: Date, locale = 'en-GB') {
  return shopDateOf(instant).setLocale(locale).toFormat('HH:mm');
}
