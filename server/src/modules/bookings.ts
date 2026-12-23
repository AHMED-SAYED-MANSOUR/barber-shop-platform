import { Router } from 'express';
import { DateTime } from 'luxon';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db.js';
import { asyncHandler, validate } from '../lib/validate.js';
import { AppError, badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { audit } from '../lib/audit.js';
import { SHOP_TZ } from '../lib/time.js';
import { getSettings } from './settings.js';
import { config } from '../config.js';
import { assertBookable, listSlots } from './availability.js';

export const availabilityRouter = Router();

availabilityRouter.get(
  '/availability',
  validate(
    z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
      serviceId: z.string().uuid().optional(),
      serviceSlug: z.string().optional(),
    }),
    'query',
  ),
  asyncHandler(async (req, res) => {
    const { date, serviceId, serviceSlug } = req.query as unknown as { date: string; serviceId?: string; serviceSlug?: string };
    const service = await prisma.service.findFirst({ where: serviceId ? { id: serviceId } : { slug: serviceSlug ?? '' } });
    if (!service) throw notFound('Service not found');
    const result = await listSlots({ date, durationMinutes: service.durationMinutes });
    res.json({ ...result, service: { id: service.id, slug: service.slug, durationMinutes: service.durationMinutes } });
  }),
);

availabilityRouter.get(
  '/quote',
  validate(
    z.object({
      serviceSlug: z.string().min(1),
      offerCode: z.string().trim().optional(),
      redeemPoints: z.coerce.number().int().min(0).max(100000).optional(),
    }),
    'query',
  ),
  asyncHandler(async (req, res) => {
    const { serviceSlug, offerCode, redeemPoints } = req.query as unknown as { serviceSlug: string; offerCode?: string; redeemPoints?: number };
    const service = await prisma.service.findFirst({ where: { slug: serviceSlug, isActive: true } });
    if (!service) throw notFound('Service not found');
    const settings = await getSettings();

    let offer = null as Awaited<ReturnType<typeof resolveOffer>>;
    let offerError: string | null = null;
    if (offerCode) {
      try {
        offer = await resolveOffer(offerCode, service.id, new Date());
      } catch (err) {
        // A bad code is an answer, not a crash: the checkout shows why it did not apply.
        offerError = err instanceof Error ? err.message : 'That offer code is not valid';
      }
    }

    const price = priceFor(service.price, offer);
    const points = redeemPoints ?? 0;
    const pointsWanted = new Prisma.Decimal(points).mul(settings.loyaltyPointValue).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    const pointsDiscount = pointsWanted.greaterThan(price.total) ? price.total : pointsWanted;
    const total = price.total.minus(pointsDiscount);

    res.json({
      service: { id: service.id, slug: service.slug, name: service.nameEn, durationMinutes: service.durationMinutes },
      currency: 'EGP',
      original: price.original.toFixed(2),
      offer: offer
        ? {
            code: offer.code,
            title: offer.titleEn,
            discountType: offer.discountType,
            discountValue: offer.discountValue.toFixed(2),
            discount: price.discount.toFixed(2),
          }
        : null,
      offerError,
      pointsDiscount: pointsDiscount.toFixed(2),
      redeemPoints: points,
      total: total.toFixed(2),
      maxRedeemablePoints: req.user ? (await prisma.user.findUnique({ where: { id: req.user.id }, select: { loyaltyPoints: true } }))?.loyaltyPoints ?? 0 : 0,
    });
  }),
);

const createBookingSchema = z
  .object({
    serviceId: z.string().uuid().optional(),
    serviceSlug: z.string().min(1).optional(),
    startsAt: z.string().datetime({ offset: true, message: 'startsAt needs an ISO timestamp with offset' }),
    offerCode: z.string().trim().min(1).optional(),
    notes: z.string().trim().max(500).optional(),
    customerName: z.string().trim().min(2).max(80).optional(),
    customerPhone: z.string().trim().min(6).max(30).optional(),
    redeemPoints: z.coerce.number().int().min(0).max(100000).optional(),
  })
  .refine((v) => Boolean(v.serviceId || v.serviceSlug), { message: 'serviceId or serviceSlug is required' });

function isOverlapError(err: unknown) {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const meta = JSON.stringify(err.meta ?? {});
    if (err.code === 'P2034') return true;
    if (meta.includes('23P01') || meta.includes('bookings_no_overlap')) return true;
  }
  const message = err instanceof Error ? err.message : '';
  return message.includes('23P01') || message.includes('bookings_no_overlap');
}

function priceFor(servicePrice: Prisma.Decimal, offer: { discountType: 'PERCENT' | 'FIXED'; discountValue: Prisma.Decimal } | null) {
  const original = new Prisma.Decimal(servicePrice);
  if (!offer) return { original, discount: new Prisma.Decimal(0), total: original };
  let discount =
    offer.discountType === 'PERCENT'
      ? original.mul(offer.discountValue).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
      : new Prisma.Decimal(offer.discountValue);
  if (discount.greaterThan(original)) discount = original;
  return { original, discount, total: original.minus(discount) };
}

async function resolveOffer(code: string | undefined, serviceId: string, now: Date) {
  if (!code) return null;
  const offer = await prisma.offer.findUnique({ where: { code: code.toUpperCase() }, include: { services: true } });
  if (!offer || !offer.isActive) throw badRequest('That offer code is not valid');
  if (offer.startsAt > now) throw new AppError(409, 'OFFER_NOT_STARTED', 'That offer has not started yet');
  if (offer.endsAt < now) throw new AppError(409, 'OFFER_EXPIRED', 'That offer has expired');
  if (offer.maxRedemptions != null && offer.redemptionCount >= offer.maxRedemptions) {
    throw new AppError(409, 'OFFER_EXHAUSTED', 'That offer has been fully redeemed');
  }
  const applies = offer.appliesToAllServices || offer.services.some((s) => s.serviceId === serviceId);
  if (!applies) throw new AppError(409, 'OFFER_NOT_APPLICABLE', 'That offer does not cover this service');
  return offer;
}

export const bookingsRouter = Router();
bookingsRouter.use(requireAuth);

bookingsRouter.post(
  '/',
  validate(createBookingSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createBookingSchema>;
    const now = new Date();

    const service = await prisma.service.findFirst({ where: body.serviceId ? { id: body.serviceId } : { slug: body.serviceSlug } });
    if (!service || !service.isActive) throw notFound('Service not found');

    const startsAt = new Date(body.startsAt);
    await assertBookable({ startsAt, durationMinutes: service.durationMinutes, now });
    const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000);

    const offer = await resolveOffer(body.offerCode, service.id, now);
    const price = priceFor(service.price, offer);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });

    // A customer should not be able to hold the diary: cap how many upcoming
    // bookings one account can keep at once, and say so plainly when it is hit.
    const active = await prisma.booking.count({
      where: { userId: user.id, status: { in: ['PENDING', 'CONFIRMED'] }, startsAt: { gte: now } },
    });
    if (active >= config.MAX_ACTIVE_BOOKINGS) {
      throw new AppError(
        409,
        'BOOKING_LIMIT',
        `You already hold ${active} upcoming bookings and the limit is ${config.MAX_ACTIVE_BOOKINGS}. Cancel one from your account or call the shop.`,
      );
    }

    // Points are spent at booking time: they come off the price here, and the
    // balance only moves inside the same transaction that creates the booking.
    const settings = await getSettings();
    const wantedPoints = body.redeemPoints ?? 0;
    if (wantedPoints > 0 && wantedPoints > user.loyaltyPoints) {
      throw badRequest(`You have ${user.loyaltyPoints} points, so ${wantedPoints} cannot be redeemed`);
    }
    const creditWanted = new Prisma.Decimal(wantedPoints).mul(settings.loyaltyPointValue).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    const credit = creditWanted.greaterThan(price.total) ? price.total : creditWanted;
    const totalAfterPoints = price.total.minus(credit);
    const discountAfterPoints = price.discount.plus(credit);

    let created: Awaited<ReturnType<typeof createBookingRow>> | null = null;
    for (let attempt = 0; attempt < 2 && !created; attempt += 1) {
      try {
        created = await createBookingRow();
      } catch (err) {
        if (!isOverlapError(err)) throw err;
        if (attempt === 1) throw conflict('That time was just taken. Pick another slot.', { code: 'SLOT_TAKEN' });
      }
    }

    async function createBookingRow() {
      return prisma.$transaction(
        async (tx) => {
          const seq = await tx.$queryRaw<{ nextval: bigint }[]>`SELECT nextval('booking_reference_seq') AS nextval`;
          const reference = `BK-${100000 + Number(seq[0].nextval)}`;
          if (offer) await tx.offer.update({ where: { id: offer.id }, data: { redemptionCount: { increment: 1 } } });

          const booking = await tx.booking.create({
            data: {
              reference,
              userId: user.id,
              serviceId: service!.id,
              offerId: offer?.id ?? null,
              status: 'CONFIRMED',
              startsAt,
              endsAt,
              priceOriginal: price.original,
              discountAmount: discountAfterPoints,
              priceTotal: totalAfterPoints,
              currency: 'EGP',
              customerName: body.customerName ?? user.name,
              customerPhone: body.customerPhone ?? user.phone ?? '',
              notes: body.notes ?? null,
            },
            include: { service: true, payment: true },
          });

          await tx.payment.create({
            data: { bookingId: booking.id, provider: 'CASH', status: 'PENDING', amount: totalAfterPoints, currency: 'EGP' },
          });

          if (wantedPoints > 0) {
            await tx.user.update({ where: { id: user.id }, data: { loyaltyPoints: { decrement: wantedPoints } } });
            await tx.loyaltyTransaction.create({
              data: {
                userId: user.id,
                bookingId: booking.id,
                points: -wantedPoints,
                reason: 'REDEMPTION',
                note: `Redeemed ${wantedPoints} points for ${credit.toFixed(2)} EGP off ${booking.reference}`,
              },
            });
          }
          await tx.notification.create({
            data: {
              userId: user.id,
              bookingId: booking.id,
              channel: 'EMAIL',
              template: 'booking_confirmed',
              payload: { reference: booking.reference, startsAt: booking.startsAt.toISOString(), service: service!.nameEn, total: totalAfterPoints.toFixed(2) },
            },
          });
          return tx.booking.findUniqueOrThrow({ where: { id: booking.id }, include: { service: true, payment: true } });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    }

    if (!created) throw conflict('That time was just taken. Pick another slot.', { code: 'SLOT_TAKEN' });

    await audit({
      action: 'booking.create',
      entity: 'Booking',
      entityId: created.id,
      after: { reference: created.reference, startsAt, serviceId: service.id, total: price.total.toFixed(2) },
      req,
    });

    res.status(201).json({ booking: serializeBooking(created) });
  }),
);

bookingsRouter.get(
  '/mine',
  asyncHandler(async (req, res) => {
    const bookings = await prisma.booking.findMany({
      where: { userId: req.user!.id },
      include: { service: true, payment: true },
      orderBy: { startsAt: 'desc' },
    });
    res.json({ bookings: bookings.map(serializeBooking) });
  }),
);

bookingsRouter.get(
  '/:id',
  validate(z.object({ id: z.string().uuid() }), 'params'),
  asyncHandler(async (req, res) => {
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { service: true, payment: true } });
    if (!booking) throw notFound('Booking not found');
    if (booking.userId !== req.user!.id && req.user!.role === 'CUSTOMER') throw forbidden();
    res.json({ booking: serializeBooking(booking) });
  }),
);

bookingsRouter.post(
  '/:id/cancel',
  validate(z.object({ id: z.string().uuid() }), 'params'),
  validate(z.object({ reason: z.string().trim().max(300).optional() })),
  asyncHandler(async (req, res) => {
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id } });
    if (!booking) throw notFound('Booking not found');
    if (booking.userId !== req.user!.id && req.user!.role === 'CUSTOMER') throw forbidden();
    if (booking.status === 'CANCELLED') throw conflict('That booking is already cancelled');
    if (booking.status === 'COMPLETED') throw conflict('Completed bookings cannot be cancelled');

    const settings = await getSettings();
    const hoursUntil = (booking.startsAt.getTime() - Date.now()) / 3_600_000;
    if (req.user!.role === 'CUSTOMER' && hoursUntil < settings.cancellationWindowHours) {
      throw new AppError(409, 'CANCELLATION_WINDOW_PASSED', `Cancellations close ${settings.cancellationWindowHours} hours before the appointment. Call the shop.`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const cancelled = await tx.booking.update({
        where: { id: booking.id },
        data: { status: 'CANCELLED', cancelledAt: new Date(), cancelledReason: req.body?.reason ?? null },
        include: { service: true, payment: true },
      });
      if (booking.offerId) {
        await tx.offer.update({ where: { id: booking.offerId }, data: { redemptionCount: { decrement: 1 } } });
      }
      await tx.notification.create({
        data: {
          userId: booking.userId,
          bookingId: booking.id,
          channel: 'EMAIL',
          template: 'booking_cancelled',
          payload: { reference: booking.reference, startsAt: booking.startsAt.toISOString() },
        },
      });
      return cancelled;
    });

    await audit({ action: 'booking.cancel', entity: 'Booking', entityId: booking.id, before: { status: booking.status }, after: { status: 'CANCELLED' }, req });
    res.json({ booking: serializeBooking(updated) });
  }),
);

bookingsRouter.patch(
  '/:id/reschedule',
  validate(z.object({ id: z.string().uuid() }), 'params'),
  validate(z.object({ startsAt: z.string().datetime({ offset: true }) })),
  asyncHandler(async (req, res) => {
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { service: true } });
    if (!booking) throw notFound('Booking not found');
    if (booking.userId !== req.user!.id && req.user!.role === 'CUSTOMER') throw forbidden();
    if (!['PENDING', 'CONFIRMED'].includes(booking.status)) throw conflict('Only open bookings can be moved');

    const startsAt = new Date(req.body.startsAt);
    await assertBookable({ startsAt, durationMinutes: booking.service.durationMinutes });
    const endsAt = new Date(startsAt.getTime() + booking.service.durationMinutes * 60_000);

    try {
      const updated = await prisma.booking.update({ where: { id: booking.id }, data: { startsAt, endsAt }, include: { service: true, payment: true } });
      await audit({ action: 'booking.reschedule', entity: 'Booking', entityId: booking.id, before: { startsAt: booking.startsAt }, after: { startsAt }, req });
      res.json({ booking: serializeBooking(updated) });
    } catch (err) {
      if (isOverlapError(err)) throw conflict('That time was just taken. Pick another slot.', { code: 'SLOT_TAKEN' });
      throw err;
    }
  }),
);

type BookingWithRelations = Prisma.BookingGetPayload<{ include: { service: true; payment: true } }>;

export function serializeBooking(booking: BookingWithRelations) {
  const local = DateTime.fromJSDate(booking.startsAt).setZone(SHOP_TZ);
  return {
    id: booking.id,
    reference: booking.reference,
    status: booking.status,
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    startsAtLocal: local.toISO(),
    date: local.toISODate(),
    time: local.toFormat('HH:mm'),
    service: {
      id: booking.service.id,
      slug: booking.service.slug,
      nameEn: booking.service.nameEn,
      nameAr: booking.service.nameAr,
      durationMinutes: booking.service.durationMinutes,
    },
    priceOriginal: booking.priceOriginal.toFixed(2),
    discountAmount: booking.discountAmount.toFixed(2),
    priceTotal: booking.priceTotal.toFixed(2),
    currency: booking.currency,
    customerName: booking.customerName,
    customerPhone: booking.customerPhone,
    notes: booking.notes,
    canCancel: ['PENDING', 'CONFIRMED'].includes(booking.status) && (booking.startsAt.getTime() - Date.now()) / 3_600_000 >= 12,
    payment: booking.payment ? { status: booking.payment.status, provider: booking.payment.provider } : null,
    createdAt: booking.createdAt,
  };
}
