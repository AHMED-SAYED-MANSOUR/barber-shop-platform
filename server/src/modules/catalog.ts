import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { asyncHandler, validate } from '../lib/validate.js';
import { notFound } from '../lib/errors.js';

export const catalogRouter = Router();

catalogRouter.get(
  '/services',
  asyncHandler(async (req, res) => {
    const includeInactive = req.query.includeInactive === 'true' && req.user?.role === 'ADMIN';
    const services = await prisma.service.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
    });
    res.json({
      services: services.map((s) => ({
        id: s.id,
        slug: s.slug,
        nameEn: s.nameEn,
        nameAr: s.nameAr,
        descriptionEn: s.descriptionEn,
        descriptionAr: s.descriptionAr,
        durationMinutes: s.durationMinutes,
        price: s.price.toFixed(2),
        currency: 'EGP',
        category: s.category,
        imageUrl: s.imageUrl,
        isActive: s.isActive,
      })),
    });
  }),
);

catalogRouter.get(
  '/services/:slug',
  validate(z.object({ slug: z.string().min(1) }), 'params'),
  asyncHandler(async (req, res) => {
    const service = await prisma.service.findUnique({ where: { slug: req.params.slug } });
    if (!service) throw notFound('Service not found');
    res.json({ service: { ...service, price: service.price.toFixed(2) } });
  }),
);

catalogRouter.get(
  '/offers',
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const offers = await prisma.offer.findMany({
      where: { isActive: true, startsAt: { lte: now }, endsAt: { gte: now } },
      orderBy: { endsAt: 'asc' },
      include: { services: { include: { service: true } } },
    });
    res.json({
      offers: offers.map((o) => ({
        id: o.id,
        code: o.code,
        titleEn: o.titleEn,
        titleAr: o.titleAr,
        descriptionEn: o.descriptionEn,
        descriptionAr: o.descriptionAr,
        discountType: o.discountType,
        discountValue: o.discountValue.toFixed(2),
        startsAt: o.startsAt,
        endsAt: o.endsAt,
        maxRedemptions: o.maxRedemptions,
        redemptionCount: o.redemptionCount,
        appliesToAllServices: o.appliesToAllServices,
        serviceSlugs: o.services.map((s) => s.service.slug),
      })),
    });
  }),
);

catalogRouter.get(
  '/gallery',
  asyncHandler(async (_req, res) => {
    const items = await prisma.galleryItem.findMany({
      where: { isPublished: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    res.json({ items });
  }),
);

catalogRouter.get(
  '/shop',
  asyncHandler(async (_req, res) => {
    const { getSettings } = await import('./settings.js');
    const settings = await getSettings();
    res.json({
      shop: {
        name: settings.name,
        nameAr: settings.nameAr,
        taglineEn: settings.taglineEn,
        taglineAr: settings.taglineAr,
        phone: settings.phone,
        whatsapp: settings.whatsapp,
        addressEn: settings.addressEn,
        addressAr: settings.addressAr,
        mapsUrl: settings.mapsUrl,
        timezone: settings.timezone,
        currency: settings.currency,
        maxAdvanceDays: settings.maxAdvanceDays,
        cancellationWindowHours: settings.cancellationWindowHours,
        loyaltyPointsPerBooking: settings.loyaltyPointsPerBooking,
      },
    });
  }),
);
