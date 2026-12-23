import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

// Prices and dates follow the chosen language, so an Arabic page reads as Arabic
// rather than English numbers in an Arabic sentence.
export function formatMoney(value: string | number, currency = 'EGP', lang: 'en' | 'ar' = 'en') {
  const n = typeof value === 'string' ? Number(value) : value;
  const amount = n.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-EG', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${amount} ${lang === 'ar' ? 'ج.م' : currency}`;
}

export function formatNumber(value: number, lang: 'en' | 'ar' = 'en') {
  return value.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { useGrouping: false });
}

export function formatDate(iso: string, lang: 'en' | 'ar' = 'en') {
  return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Africa/Cairo' });
}

// Arabic-Indic digits for numbers that arrive as plain strings: clock labels, ISO dates, counters.
const AR_DIGITS = ['\u0660','\u0661','\u0662','\u0663','\u0664','\u0665','\u0666','\u0667','\u0668','\u0669'];

export function toArabicDigits(text: string) {
  return text.replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);
}

export function digits(value: string | number, lang: 'en' | 'ar' = 'en') {
  const text = String(value);
  return lang === 'ar' ? toArabicDigits(text) : text;
}

export function formatTime(iso: string, lang: 'en' | 'ar' = 'en') {
  return new Date(iso).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' });
}

export function formatClock(value: string, lang: 'en' | 'ar' = 'en') {
  return digits(value, lang);
}
