import { Router } from 'express';
import { DateTime } from 'luxon';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db.js';
import { drainNotifications } from './notifications.js';
import { queueAdminRouter, queueSnapshot } from './queue.js';
import { asyncHandler, validate } from '../lib/validate.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { audit } from '../lib/audit.js';
import { SHOP_TZ } from '../lib/time.js';
import { blindIndex, looksLikePhone } from '../lib/field-crypto.js';
import { getSettings } from './settings.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('ADMIN', 'STAFF'));

const ZERO = new Prisma.Decimal(0);

function money(value: Prisma.Decimal | null | undefined) {
  return (value ?? ZERO).toFixed(2);
}

function shopDay(instant: Date) {
  return DateTime.fromJSDate(instant).setZone(SHOP_TZ).toISODate()!;
}

adminRouter.get(
  '/overview',
  validate(z.object({ days: z.coerce.number().int().min(7).max(365).default(30) }), 'query'),
  asyncHandler(async (req, res) => {
    const days = Number((req.query as unknown as { days: number }).days);
    const now = new Date();
    const from = DateTime.now().setZone(SHOP_TZ).startOf('day').minus({ days: days - 1 }).toUTC().toJSDate();

    const bookings = await prisma.booking.findMany({
      where: { startsAt: { gte: from } },
      select: { id: true, status: true, startsAt: true, priceTotal: true, discountAmount: true, serviceId: true, userId: true },
      orderBy: { startsAt: 'asc' },
    });

    const delivered = bookings.filter((b) => ['CONFIRMED', 'COMPLETED'].includes(b.status) && b.startsAt <= now);
    const revenue = delivered.reduce((sum, b) => sum.plus(b.priceTotal), ZERO);
    const discounts = delivered.reduce((sum, b) => sum.plus(b.discountAmount), ZERO);

    const byDay = new Map<string, { date: string; revenue: Prisma.Decimal; bookings: number }>();
    for (let i = 0; i < days; i += 1) {
      const date = DateTime.now().setZone(SHOP_TZ).startOf('day').minus({ days: days - 1 - i }).toISODate()!;
      byDay.set(date, { date, revenue: ZERO, bookings: 0 });
    }
    for (const b of bookings) {
      const row = byDay.get(shopDay(b.startsAt));
      if (!row) continue;
      row.bookings += 1;
      if (['CONFIRMED', 'COMPLETED'].includes(b.status) && b.startsAt <= now) row.revenue = row.revenue.plus(b.priceTotal);
    }

    const statusCounts = bookings.reduce<Record<string, number>>((acc, b) => {
      acc[b.status] = (acc[b.status] ?? 0) + 1;
      return acc;
    }, {});

    const services = await prisma.service.findMany({ select: { id: true, nameEn: true } });
    const names = new Map(services.map((s) => [s.id, s.nameEn]));
    const perService = new Map<string, { serviceId: string; name: string; bookings: number; revenue: Prisma.Decimal }>();
    for (const b of delivered) {
      const entry = perService.get(b.serviceId) ?? { serviceId: b.serviceId, name: names.get(b.serviceId) ?? 'Service', bookings: 0, revenue: ZERO };
      entry.bookings += 1;
      entry.revenue = entry.revenue.plus(b.priceTotal);
      perService.set(b.serviceId, entry);
    }

    const newCustomers = await prisma.user.count({ where: { role: 'CUSTOMER', createdAt: { gte: from } } });
    const totalCustomers = await prisma.user.count({ where: { role: 'CUSTOMER' } });
    const upcoming = await prisma.booking.count({ where: { status: { in: ['PENDING', 'CONFIRMED'] }, startsAt: { gte: now } } });
    const cancellations = bookings.filter((b) => b.status === 'CANCELLED').length;
    const finished = bookings.filter((b) => b.startsAt <= now).length;
    const settings = await getSettings();

    res.json({
      range: { days, from: from.toISOString(), to: now.toISOString() },
      currency: settings.currency,
      totals: {
        revenue: money(revenue),
        discounts: money(discounts),
        bookings: bookings.length,
        delivered: delivered.length,
        upcoming,
        newCustomers,
        totalCustomers,
        cancellations,
        cancellationRate: finished === 0 ? 0 : Math.round((cancellations / finished) * 1000) / 10,
        averageTicket: delivered.length === 0 ? '0.00' : money(revenue.div(delivered.length)),
      },
      byDay: [...byDay.values()].map((d) => ({ date: d.date, revenue: money(d.revenue), bookings: d.bookings })),
      byStatus: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
      byService: [...perService.values()]
        .sort((a, b) => b.revenue.comparedTo(a.revenue))
        .map((s) => ({ serviceId: s.serviceId, name: s.name, bookings: s.bookings, revenue: money(s.revenue) })),
    });
  }),
);

adminRouter.get(
  '/bookings',
  validate(
    z.object({
      from: z.string().optional(),
      to: z.string().optional(),
      status: z.enum(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).optional(),
      q: z.string().trim().max(80).optional(),
      limit: z.coerce.number().int().min(1).max(200).default(100),
    }),
    'query',
  ),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as { from?: string; to?: string; status?: string; q?: string; limit: number };
    const where: Prisma.BookingWhereInput = {};
    if (query.from || query.to) {
      where.startsAt = {
        ...(query.from ? { gte: new Date(`${query.from}T00:00:00+02:00`) } : {}),
        ...(query.to ? { lte: new Date(`${query.to}T23:59:59+02:00`) } : {}),
      };
    }
    if (query.status) where.status = query.status as Prisma.BookingWhereInput['status'];
    if (query.q) {
      where.OR = [
        { reference: { contains: query.q, mode: 'insensitive' } },
        { customerName: { contains: query.q, mode: 'insensitive' } },
        { customerPhone: { contains: query.q } },
        { user: { email: { contains: query.q, mode: 'insensitive' } } },
      ];
    }

    const bookings = await prisma.booking.findMany({
      where,
      include: { service: true, user: { select: { email: true } }, payment: true },
      orderBy: { startsAt: 'desc' },
      take: query.limit,
    });

    res.json({
      bookings: bookings.map((b) => ({
        id: b.id,
        reference: b.reference,
        status: b.status,
        date: shopDay(b.startsAt),
        time: DateTime.fromJSDate(b.startsAt).setZone(SHOP_TZ).toFormat('HH:mm'),
        startsAt: b.startsAt,
        endsAt: b.endsAt,
        service: { id: b.service.id, nameEn: b.service.nameEn, durationMinutes: b.service.durationMinutes },
        customer: { id: b.userId, name: b.customerName, phone: b.customerPhone, email: b.user.email },
        priceTotal: b.priceTotal.toFixed(2),
        discountAmount: b.discountAmount.toFixed(2),
        currency: b.currency,
        paymentStatus: b.payment?.status ?? null,
        notes: b.notes,
        createdAt: b.createdAt,
      })),
    });
  }),
);

adminRouter.patch(
  '/bookings/:id/status',
  validate(z.object({ id: z.string().uuid() }), 'params'),
  validate(z.object({ status: z.enum(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']) })),
  asyncHandler(async (req, res) => {
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id } });
    if (!booking) throw notFound('Booking not found');
    if (booking.status === req.body.status) throw conflict('That booking already has this status');

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: { status: req.body.status, cancelledAt: req.body.status === 'CANCELLED' ? new Date() : booking.cancelledAt },
    });

    if (req.body.status === 'COMPLETED' && booking.status !== 'COMPLETED') {
      const settings = await getSettings();
      if (settings.loyaltyPointsPerBooking > 0) {
        await prisma.$transaction([
          prisma.loyaltyTransaction.create({
            data: { userId: booking.userId, bookingId: booking.id, points: settings.loyaltyPointsPerBooking, reason: 'BOOKING_COMPLETED', note: 'Visit completed' },
          }),
          prisma.user.update({ where: { id: booking.userId }, data: { loyaltyPoints: { increment: settings.loyaltyPointsPerBooking } } }),
        ]);
      }
      await prisma.payment.updateMany({ where: { bookingId: booking.id, status: 'PENDING' }, data: { status: 'PAID', paidAt: new Date() } });
    }

    await audit({ action: 'admin.booking.status', entity: 'Booking', entityId: booking.id, before: { status: booking.status }, after: { status: updated.status }, req });
    res.json({ booking: { id: updated.id, status: updated.status } });
  }),
);

const serviceSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]+$/, 'lowercase letters, numbers and dashes'),
  nameEn: z.string().trim().min(2).max(80),
  nameAr: z.string().trim().min(2).max(80),
  descriptionEn: z.string().trim().max(400).nullable().optional(),
  descriptionAr: z.string().trim().max(400).nullable().optional(),
  durationMinutes: z.coerce.number().int().min(5).max(480),
  price: z.coerce.number().min(0).max(100000),
  category: z.enum(['HAIR', 'BEARD', 'SHAVE', 'COLOR', 'KIDS', 'PACKAGE']).default('HAIR'),
  imageUrl: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

adminRouter.get(
  '/services',
  asyncHandler(async (_req, res) => {
    const services = await prisma.service.findMany({ orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }] });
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
        category: s.category,
        imageUrl: s.imageUrl,
        isActive: s.isActive,
        sortOrder: s.sortOrder,
      })),
    });
  }),
);

adminRouter.post(
  '/services',
  validate(serviceSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof serviceSchema>;
    const created = await prisma.service.create({ data: { ...body, price: new Prisma.Decimal(body.price.toFixed(2)) } });
    await audit({ action: 'admin.service.create', entity: 'Service', entityId: created.id, after: body, req });
    res.status(201).json({ service: { id: created.id } });
  }),
);

adminRouter.patch(
  '/services/:id',
  validate(z.object({ id: z.string().uuid() }), 'params'),
  validate(serviceSchema.partial()),
  asyncHandler(async (req, res) => {
    const before = await prisma.service.findUnique({ where: { id: req.params.id } });
    if (!before) throw notFound('Service not found');
    const body = req.body as Partial<z.infer<typeof serviceSchema>>;
    const updated = await prisma.service.update({
      where: { id: before.id },
      data: { ...body, ...(body.price !== undefined ? { price: new Prisma.Decimal(body.price.toFixed(2)) } : {}) },
    });
    await audit({ action: 'admin.service.update', entity: 'Service', entityId: before.id, before, after: updated, req });
    res.json({ service: { id: updated.id } });
  }),
);

const offerSchema = z.object({
  code: z.string().trim().min(3).max(24).transform((v) => v.toUpperCase()),
  titleEn: z.string().trim().min(2).max(90),
  titleAr: z.string().trim().min(2).max(90),
  descriptionEn: z.string().trim().max(400).nullable().optional(),
  descriptionAr: z.string().trim().max(400).nullable().optional(),
  discountType: z.enum(['PERCENT', 'FIXED']),
  discountValue: z.coerce.number().positive().max(100000),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  maxRedemptions: z.coerce.number().int().positive().max(100000).nullable().optional(),
  appliesToAllServices: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

adminRouter.get(
  '/offers',
  asyncHandler(async (_req, res) => {
    const offers = await prisma.offer.findMany({ orderBy: { endsAt: 'desc' }, include: { services: true } });
    res.json({
      offers: offers.map((o) => ({
        id: o.id,
        code: o.code,
        titleEn: o.titleEn,
        titleAr: o.titleAr,
        descriptionEn: o.descriptionEn,
        discountType: o.discountType,
        discountValue: o.discountValue.toFixed(2),
        startsAt: o.startsAt,
        endsAt: o.endsAt,
        maxRedemptions: o.maxRedemptions,
        redemptionCount: o.redemptionCount,
        isActive: o.isActive,
        appliesToAllServices: o.appliesToAllServices,
        serviceIds: o.services.map((s) => s.serviceId),
      })),
    });
  }),
);

adminRouter.post(
  '/offers',
  validate(offerSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof offerSchema>;
    if (new Date(body.startsAt) >= new Date(body.endsAt)) throw badRequest('The offer must end after it starts');
    const created = await prisma.offer.create({
      data: {
        ...body,
        startsAt: new Date(body.startsAt),
        endsAt: new Date(body.endsAt),
        discountValue: new Prisma.Decimal(body.discountValue.toFixed(2)),
      },
    });
    await audit({ action: 'admin.offer.create', entity: 'Offer', entityId: created.id, after: body, req });
    res.status(201).json({ offer: { id: created.id } });
  }),
);

adminRouter.patch(
  '/offers/:id',
  validate(z.object({ id: z.string().uuid() }), 'params'),
  validate(offerSchema.partial()),
  asyncHandler(async (req, res) => {
    const before = await prisma.offer.findUnique({ where: { id: req.params.id } });
    if (!before) throw notFound('Offer not found');
    const body = req.body as Partial<z.infer<typeof offerSchema>>;
    const updated = await prisma.offer.update({
      where: { id: before.id },
      data: {
        ...body,
        ...(body.startsAt ? { startsAt: new Date(body.startsAt) } : {}),
        ...(body.endsAt ? { endsAt: new Date(body.endsAt) } : {}),
        ...(body.discountValue !== undefined ? { discountValue: new Prisma.Decimal(body.discountValue.toFixed(2)) } : {}),
      },
    });
    await audit({ action: 'admin.offer.update', entity: 'Offer', entityId: before.id, before, after: updated, req });
    res.json({ offer: { id: updated.id } });
  }),
);

adminRouter.get(
  '/hours',
  asyncHandler(async (_req, res) => {
    const hours = await prisma.businessHour.findMany({ orderBy: { dayOfWeek: 'asc' } });
    const exceptions = await prisma.scheduleException.findMany({ orderBy: { date: 'asc' }, take: 90 });
    res.json({
      hours: hours.map((h) => ({
        dayOfWeek: h.dayOfWeek,
        isClosed: h.isClosed,
        openMinute: h.openMinute,
        closeMinute: h.closeMinute,
        breakStartMinute: h.breakStartMinute,
        breakEndMinute: h.breakEndMinute,
      })),
      exceptions: exceptions.map((e) => ({
        id: e.id,
        date: DateTime.fromJSDate(e.date).toISODate(),
        isClosed: e.isClosed,
        openMinute: e.openMinute,
        closeMinute: e.closeMinute,
        reason: e.reason,
      })),
    });
  }),
);

adminRouter.put(
  '/hours',
  validate(
    z.object({
      hours: z
        .array(
          z.object({
            dayOfWeek: z.coerce.number().int().min(0).max(6),
            isClosed: z.boolean(),
            openMinute: z.coerce.number().int().min(0).max(1439),
            closeMinute: z.coerce.number().int().min(1).max(1440),
            breakStartMinute: z.coerce.number().int().min(0).max(1439).nullable().optional(),
            breakEndMinute: z.coerce.number().int().min(1).max(1440).nullable().optional(),
          }),
        )
        .length(7),
    }),
  ),
  asyncHandler(async (req, res) => {
    const { hours } = req.body as { hours: Array<{ dayOfWeek: number; isClosed: boolean; openMinute: number; closeMinute: number; breakStartMinute?: number | null; breakEndMinute?: number | null }> };
    for (const h of hours) {
      if (!h.isClosed && h.closeMinute <= h.openMinute) throw badRequest(`Day ${h.dayOfWeek}: closing must be after opening`);
      const data = {
        isClosed: h.isClosed,
        openMinute: h.openMinute,
        closeMinute: h.closeMinute,
        breakStartMinute: h.breakStartMinute ?? null,
        breakEndMinute: h.breakEndMinute ?? null,
      };
      await prisma.businessHour.upsert({ where: { dayOfWeek: h.dayOfWeek }, update: data, create: { dayOfWeek: h.dayOfWeek, ...data } });
    }
    await audit({ action: 'admin.hours.update', entity: 'BusinessHour', after: hours, req });
    res.json({ ok: true });
  }),
);

adminRouter.post(
  '/exceptions',
  validate(
    z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      isClosed: z.boolean().default(true),
      openMinute: z.coerce.number().int().min(0).max(1439).nullable().optional(),
      closeMinute: z.coerce.number().int().min(1).max(1440).nullable().optional(),
      reason: z.string().trim().max(120).nullable().optional(),
    }),
  ),
  asyncHandler(async (req, res) => {
    const body = req.body as { date: string; isClosed: boolean; openMinute?: number | null; closeMinute?: number | null; reason?: string | null };
    const date = new Date(`${body.date}T00:00:00.000Z`);
    const created = await prisma.scheduleException.upsert({
      where: { date },
      update: { isClosed: body.isClosed, openMinute: body.openMinute ?? null, closeMinute: body.closeMinute ?? null, reason: body.reason ?? null },
      create: { date, isClosed: body.isClosed, openMinute: body.openMinute ?? null, closeMinute: body.closeMinute ?? null, reason: body.reason ?? null },
    });
    await audit({ action: 'admin.exception.upsert', entity: 'ScheduleException', entityId: created.id, after: body, req });
    res.status(201).json({ exception: { id: created.id } });
  }),
);

adminRouter.delete(
  '/exceptions/:id',
  validate(z.object({ id: z.string().uuid() }), 'params'),
  asyncHandler(async (req, res) => {
    await prisma.scheduleException.delete({ where: { id: req.params.id } });
    await audit({ action: 'admin.exception.delete', entity: 'ScheduleException', entityId: req.params.id, req });
    res.status(204).send();
  }),
);

adminRouter.get(
  '/customers',
  validate(z.object({ q: z.string().trim().max(80).optional(), limit: z.coerce.number().int().min(1).max(200).default(100) }), 'query'),
  asyncHandler(async (req, res) => {
    const { q, limit } = req.query as unknown as { q?: string; limit: number };
    const customers = await prisma.user.findMany({
      where: {
        role: 'CUSTOMER',
        // A phone number is stored sealed, so it is matched through its blind index.
        ...(q ? { OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
          ...(looksLikePhone(q) && blindIndex(q) ? [{ phoneIndex: blindIndex(q)! }] : [{ phone: { contains: q } }]),
        ] } : {}),
      },
      include: { bookings: { select: { priceTotal: true, status: true, startsAt: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    res.json({
      customers: customers.map((c) => {
        const delivered = c.bookings.filter((b) => ['CONFIRMED', 'COMPLETED'].includes(b.status) && b.startsAt <= new Date());
        return {
          id: c.id,
          name: c.name,
          email: c.email,
          phone: c.phone,
          loyaltyPoints: c.loyaltyPoints,
          createdAt: c.createdAt,
          visits: delivered.length,
          spend: money(delivered.reduce((sum, b) => sum.plus(b.priceTotal), ZERO)),
          lastVisit: delivered.length === 0 ? null : delivered.map((b) => b.startsAt).sort((a, b) => b.getTime() - a.getTime())[0],
        };
      }),
    });
  }),
);

// Removing an account is only safe while it holds no booking history: the diary
// is the shop's record, so a customer who has ever booked stays on file.
adminRouter.delete(
  '/customers/:id',
  requireRole('ADMIN'),
  validate(z.object({ id: z.string().uuid() }), 'params'),
  asyncHandler(async (req, res) => {
    const customer = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, role: true, email: true, name: true } });
    if (!customer || customer.role !== 'CUSTOMER') throw notFound('Customer not found');
    const bookings = await prisma.booking.count({ where: { userId: customer.id } });
    if (bookings > 0) {
      throw conflict('That customer has bookings on file, so the account cannot be deleted. Deactivate it instead, or cancel and clear the bookings first.');
    }
    await prisma.user.delete({ where: { id: customer.id } });
    await audit({ action: 'admin.customer.delete', entity: 'User', entityId: customer.id, before: { email: customer.email, name: customer.name }, req });
    res.status(204).send();
  }),
);

const gallerySchema = z.object({
  title: z.string().trim().min(2).max(80),
  titleAr: z.string().trim().max(80).nullable().optional(),
  imageUrl: z.string().trim().min(1).max(500),
  styleTag: z.string().trim().max(40).nullable().optional(),
  barberName: z.string().trim().max(60).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  isPublished: z.boolean().default(true),
});

adminRouter.get(
  '/gallery',
  asyncHandler(async (_req, res) => {
    const items = await prisma.galleryItem.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }] });
    res.json({ items });
  }),
);

adminRouter.post(
  '/gallery',
  validate(gallerySchema),
  asyncHandler(async (req, res) => {
    const created = await prisma.galleryItem.create({ data: req.body as z.infer<typeof gallerySchema> });
    await audit({ action: 'admin.gallery.create', entity: 'GalleryItem', entityId: created.id, after: req.body, req });
    res.status(201).json({ item: created });
  }),
);

adminRouter.patch(
  '/gallery/:id',
  validate(z.object({ id: z.string().uuid() }), 'params'),
  validate(gallerySchema.partial()),
  asyncHandler(async (req, res) => {
    const updated = await prisma.galleryItem.update({ where: { id: req.params.id }, data: req.body as Partial<z.infer<typeof gallerySchema>> });
    await audit({ action: 'admin.gallery.update', entity: 'GalleryItem', entityId: updated.id, after: req.body, req });
    res.json({ item: updated });
  }),
);

adminRouter.delete(
  '/gallery/:id',
  validate(z.object({ id: z.string().uuid() }), 'params'),
  asyncHandler(async (req, res) => {
    await prisma.galleryItem.delete({ where: { id: req.params.id } });
    await audit({ action: 'admin.gallery.delete', entity: 'GalleryItem', entityId: req.params.id, req });
    res.status(204).send();
  }),
);

adminRouter.get(
  '/payments',
  validate(z.object({ status: z.enum(['PENDING', 'PAID', 'REFUNDED', 'FAILED']).optional(), limit: z.coerce.number().int().min(1).max(200).default(100) }), 'query'),
  asyncHandler(async (req, res) => {
    const { status, limit } = req.query as unknown as { status?: 'PENDING' | 'PAID' | 'REFUNDED' | 'FAILED'; limit: number };
    const payments = await prisma.payment.findMany({
      where: status ? { status } : {},
      include: { booking: { include: { service: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    const totals = await prisma.payment.groupBy({ by: ['status'], _sum: { amount: true }, _count: { _all: true } });
    res.json({
      payments: payments.map((p) => ({
        id: p.id,
        bookingId: p.bookingId,
        reference: p.booking.reference,
        service: p.booking.service.nameEn,
        customer: p.booking.customerName,
        date: shopDay(p.booking.startsAt),
        time: DateTime.fromJSDate(p.booking.startsAt).setZone(SHOP_TZ).toFormat('HH:mm'),
        amount: p.amount.toFixed(2),
        currency: p.currency,
        provider: p.provider,
        status: p.status,
        paidAt: p.paidAt,
      })),
      totals: totals.map((t) => ({ status: t.status, amount: money(t._sum.amount), count: t._count._all })),
    });
  }),
);

adminRouter.patch(
  '/payments/:id',
  validate(z.object({ id: z.string().uuid() }), 'params'),
  validate(z.object({ status: z.enum(['PENDING', 'PAID', 'REFUNDED', 'FAILED']) })),
  asyncHandler(async (req, res) => {
    const payment = await prisma.payment.findUnique({ where: { id: req.params.id } });
    if (!payment) throw notFound('Payment not found');
    const updated = await prisma.payment.update({
      where: { id: payment.id },
      data: { status: req.body.status, paidAt: req.body.status === 'PAID' ? new Date() : payment.paidAt },
    });
    await audit({ action: 'admin.payment.status', entity: 'Payment', entityId: payment.id, before: { status: payment.status }, after: { status: updated.status }, req });
    res.json({ payment: { id: updated.id, status: updated.status } });
  }),
);

adminRouter.get(
  '/notifications',
  validate(z.object({ status: z.enum(['QUEUED', 'SENT', 'FAILED']).optional(), limit: z.coerce.number().int().min(1).max(200).default(100) }), 'query'),
  asyncHandler(async (req, res) => {
    const { status, limit } = req.query as unknown as { status?: 'QUEUED' | 'SENT' | 'FAILED'; limit: number };
    const notifications = await prisma.notification.findMany({
      where: status ? { status } : {},
      include: { booking: { select: { reference: true } }, user: { select: { email: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    const counts = await prisma.notification.groupBy({ by: ['status'], _count: { _all: true } });
    res.json({
      notifications: notifications.map((n) => ({
        id: n.id,
        channel: n.channel,
        template: n.template,
        status: n.status,
        payload: n.payload,
        to: n.user?.email ?? null,
        reference: n.booking?.reference ?? null,
        createdAt: n.createdAt,
        sentAt: n.sentAt,
        error: n.error,
      })),
      counts: counts.map((c) => ({ status: c.status, count: c._count._all })),
    });
  }),
);

adminRouter.get(
  '/reviews',
  validate(z.object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional() }), 'query'),
  asyncHandler(async (req, res) => {
    const { status } = req.query as unknown as { status?: 'PENDING' | 'APPROVED' | 'REJECTED' };
    const reviews = await prisma.review.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { user: { select: { email: true } }, booking: { select: { reference: true } } },
    });
    const counts = await prisma.review.groupBy({ by: ['status'], _count: { _all: true } });
    res.json({
      reviews: reviews.map((r) => ({
        id: r.id, authorName: r.authorName, rating: r.rating, comment: r.comment, status: r.status,
        createdAt: r.createdAt, moderatedAt: r.moderatedAt, email: r.user?.email ?? null, reference: r.booking?.reference ?? null,
      })),
      counts: counts.map((c) => ({ status: c.status, count: c._count._all })),
    });
  }),
);

adminRouter.patch(
  '/reviews/:id',
  validate(z.object({ id: z.string().uuid() }), 'params'),
  validate(z.object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED']) })),
  asyncHandler(async (req, res) => {
    const updated = await prisma.review.update({
      where: { id: req.params.id },
      data: { status: req.body.status, moderatedAt: new Date(), moderatedBy: req.user!.id },
    });
    await audit({ action: 'admin.review.status', entity: 'Review', entityId: updated.id, after: { status: updated.status }, req });
    res.json({ review: { id: updated.id, status: updated.status } });
  }),
);

adminRouter.use('/queue', queueAdminRouter);

adminRouter.get('/queue-snapshot', asyncHandler(async (_req, res) => res.json(await queueSnapshot())));

adminRouter.post(
  '/notifications/drain',
  asyncHandler(async (req, res) => {
    const result = await drainNotifications(25);
    await audit({ action: 'admin.notification.drain', entity: 'Notification', entityId: null, after: result, req });
    res.json(result);
  }),
);

adminRouter.patch(
  '/notifications/:id',
  validate(z.object({ id: z.string().uuid() }), 'params'),
  validate(z.object({ status: z.enum(['QUEUED', 'SENT', 'FAILED']) })),
  asyncHandler(async (req, res) => {
    const updated = await prisma.notification.update({
      where: { id: req.params.id },
      data: { status: req.body.status, sentAt: req.body.status === 'SENT' ? new Date() : null },
    });
    await audit({ action: 'admin.notification.status', entity: 'Notification', entityId: updated.id, after: { status: updated.status }, req });
    res.json({ notification: { id: updated.id, status: updated.status } });
  }),
);
