import { prisma } from '../db.js';

export const DEFAULT_SETTINGS = {
  id: 'default',
  name: 'Fade & Blade',
  nameAr: 'فيد آند بليد',
  taglineEn: 'Sharp cuts, hot towels, no waiting room.',
  taglineAr: 'قصّة نظيفة، فوطة سخنة، ومن غير انتظار.',
  phone: '+20 100 000 0000',
  whatsapp: '+20 100 000 0000',
  addressEn: '12 El Nasr St, Nasr City, Cairo',
  addressAr: '١٢ شارع النصر، مدينة نصر، القاهرة',
  mapsUrl: null,
  timezone: 'Africa/Cairo',
  currency: 'EGP',
  slotIntervalMinutes: 15,
  bufferMinutes: 10,
  minLeadTimeMinutes: 60,
  maxAdvanceDays: 45,
  cancellationWindowHours: 12,
  loyaltyPointsPerBooking: 10,
};

export async function getSettings() {
  const existing = await prisma.shopSettings.findUnique({ where: { id: 'default' } });
  if (existing) return existing;
  return prisma.shopSettings.create({ data: DEFAULT_SETTINGS });
}
