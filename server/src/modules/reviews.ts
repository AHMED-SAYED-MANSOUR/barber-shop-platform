import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { asyncHandler, validate } from '../lib/validate.js';
import { badRequest, conflict } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';

export const reviewsRouter = Router();

reviewsRouter.get(
  '/',
  validate(z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) }), 'query'),
  asyncHandler(async (req, res) => {
    const { limit } = req.query as unknown as { limit: number };
    const [items, agg] = await Promise.all([
      prisma.review.findMany({
        where: { status: 'APPROVED' },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: { id: true, authorName: true, rating: true, comment: true, createdAt: true },
      }),
      prisma.review.aggregate({ where: { status: 'APPROVED' }, _avg: { rating: true }, _count: { _all: true } }),
    ]);
    res.json({
      reviews: items,
      summary: {
        count: agg._count._all,
        average: agg._avg.rating ? Math.round(agg._avg.rating * 10) / 10 : null,
      },
    });
  }),
);

reviewsRouter.post(
  '/',
  requireAuth,
  validate(z.object({
    rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().trim().max(600).optional(),
    bookingId: z.string().uuid().optional(),
  })),
  asyncHandler(async (req, res) => {
    const { rating, comment, bookingId } = req.body as { rating: number; comment?: string; bookingId?: string };
    const userId = req.user!.id;

    if (bookingId) {
      const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
      if (!booking || booking.userId !== userId) throw badRequest('That booking is not yours');
      if (booking.status !== 'COMPLETED') throw badRequest('You can review a visit once it is marked completed');
      const existing = await prisma.review.findFirst({ where: { bookingId } });
      if (existing) throw conflict('You already reviewed that visit');
    }

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
    const review = await prisma.review.create({
      data: { userId, bookingId: bookingId ?? null, authorName: user.name.split(' ')[0], rating, comment: comment ?? null },
    });
    // Nothing goes public until an admin approves it.
    res.status(201).json({ review: { id: review.id, status: review.status, rating: review.rating } });
  }),
);

reviewsRouter.get(
  '/mine',
  requireAuth,
  asyncHandler(async (req, res) => {
    const reviews = await prisma.review.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, rating: true, comment: true, status: true, createdAt: true, bookingId: true },
    });
    res.json({ reviews });
  }),
);
