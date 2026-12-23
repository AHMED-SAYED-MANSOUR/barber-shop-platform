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
