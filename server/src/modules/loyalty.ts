import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { asyncHandler } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { getSettings } from './settings.js';

export const loyaltyRouter = Router();

loyaltyRouter.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const settings = await getSettings();
    const [user, history, completed] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: req.user!.id }, select: { loyaltyPoints: true } }),
      prisma.loyaltyTransaction.findMany({
        where: { userId: req.user!.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: { id: true, points: true, reason: true, note: true, createdAt: true, bookingId: true },
      }),
      prisma.booking.count({ where: { userId: req.user!.id, status: 'COMPLETED' } }),
    ]);

    const value = new Prisma.Decimal(user.loyaltyPoints).mul(settings.loyaltyPointValue);
    const earned = history.filter((h) => h.points > 0).reduce((sum, h) => sum + h.points, 0);
    const spent = history.filter((h) => h.points < 0).reduce((sum, h) => sum - h.points, 0);

    res.json({
      points: user.loyaltyPoints,
      pointValue: settings.loyaltyPointValue.toFixed(2),
      valueEgp: value.toDecimalPlaces(2).toFixed(2),
      pointsPerBooking: settings.loyaltyPointsPerBooking,
      currency: settings.currency,
      earned,
      spent,
      visits: completed,
      history: history.map((h) => ({
        id: h.id,
        points: h.points,
        reason: h.reason,
        note: h.note,
        bookingId: h.bookingId,
        createdAt: h.createdAt,
      })),
    });
  }),
);
