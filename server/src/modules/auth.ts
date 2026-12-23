import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../db.js';
import { asyncHandler, validate } from '../lib/validate.js';
import { conflict, unauthorized } from '../lib/errors.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { hashToken, newFamilyId, newRefreshToken, signAccessToken } from '../lib/tokens.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { audit } from '../lib/audit.js';

export const authRouter = Router();

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: config.isTest ? 1000 : 30, standardHeaders: 'draft-7', legacyHeaders: false });

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().min(6).max(30).optional(),
  password: z.string().min(8, 'Use at least 8 characters').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

const REFRESH_COOKIE = 'barber_refresh';

/**
 * A shop admin session is short lived on purpose: the demo login gets passed
 * around, and a desk browser left open should not stay an admin for a month.
 * Customers keep the long session so they are not signed out between visits.
 */
function sessionTtlMs(role: 'CUSTOMER' | 'STAFF' | 'ADMIN') {
  const hours = role === 'CUSTOMER' ? null : config.ADMIN_SESSION_HOURS;
  return hours ? hours * 3_600_000 : config.REFRESH_TOKEN_TTL_DAYS * 86_400_000;
}

function refreshCookieOptions(expires: Date) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: config.isProd,
    path: '/api/auth',
    expires,
  };
}

async function issueSession(user: { id: string; email: string; role: 'CUSTOMER' | 'STAFF' | 'ADMIN'; name: string }, familyId: string, req: { get: (k: string) => string | undefined; ip?: string }) {
  const { token, tokenHash } = newRefreshToken();
  const expiresAt = new Date(Date.now() + sessionTtlMs(user.role));
  await prisma.refreshToken.create({
    data: { userId: user.id, tokenHash, familyId, expiresAt, userAgent: req.get('user-agent') ?? null, ip: req.ip ?? null },
  });
  return {
    accessToken: signAccessToken({ sub: user.id, role: user.role, email: user.email }),
    refreshToken: token,
    expiresAt,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  };
}

authRouter.post(
  '/register',
  limiter,
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, phone, password } = req.body as z.infer<typeof registerSchema>;
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw conflict('An account with that email already exists');

    const settings = await prisma.shopSettings.findUnique({ where: { id: 'default' } });
    const signupPoints = 0;
    const user = await prisma.user.create({
      data: { name, email, phone: phone ?? null, passwordHash: await hashPassword(password), role: 'CUSTOMER', loyaltyPoints: signupPoints },
    });
    if (signupPoints > 0) {
      await prisma.loyaltyTransaction.create({ data: { userId: user.id, points: signupPoints, reason: 'SIGNUP_BONUS', note: 'Welcome bonus' } });
    }
    void settings;

    const session = await issueSession(user, newFamilyId(), req);
    await audit({ action: 'auth.register', entity: 'User', entityId: user.id, req });
    res
      .cookie(REFRESH_COOKIE, session.refreshToken, refreshCookieOptions(session.expiresAt))
      .status(201)
      .json({ accessToken: session.accessToken, user: session.user });
  }),
);

authRouter.post(
  '/login',
  limiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive || !(await verifyPassword(password, user.passwordHash))) {
      throw unauthorized('Email or password is incorrect');
    }
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const session = await issueSession(user, newFamilyId(), req);
    res.cookie(REFRESH_COOKIE, session.refreshToken, refreshCookieOptions(session.expiresAt)).json({
      accessToken: session.accessToken,
      user: session.user,
    });
  }),
);

authRouter.post(
  '/refresh',
  limiter,
  asyncHandler(async (req, res) => {
    const presented = req.cookies?.[REFRESH_COOKIE] ?? (req.body?.refreshToken as string | undefined);
    if (!presented) throw unauthorized('No refresh token');
    const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(presented) }, include: { user: true } });
    if (!stored) throw unauthorized('Refresh token not recognised');

    if (stored.revokedAt || stored.expiresAt < new Date()) {
      // Reuse of a rotated token: kill the whole family.
      await prisma.refreshToken.updateMany({ where: { familyId: stored.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      throw unauthorized('Session expired, sign in again');
    }

    const user = stored.user;
    const { token, tokenHash } = newRefreshToken();
    const expiresAt = new Date(Date.now() + sessionTtlMs(user.role));
    const created = await prisma.$transaction(async (tx) => {
      const next = await tx.refreshToken.create({
        data: { userId: user.id, tokenHash, familyId: stored.familyId, expiresAt, userAgent: req.get('user-agent') ?? null, ip: req.ip ?? null },
      });
      await tx.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date(), replacedByTokenId: next.id } });
      return next;
    });
    void created;

    res.cookie(REFRESH_COOKIE, token, refreshCookieOptions(expiresAt)).json({
      accessToken: signAccessToken({ sub: user.id, role: user.role, email: user.email }),
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  }),
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const presented = req.cookies?.[REFRESH_COOKIE] ?? (req.body?.refreshToken as string | undefined);
    if (presented) {
      await prisma.refreshToken.updateMany({ where: { tokenHash: hashToken(presented), revokedAt: null }, data: { revokedAt: new Date() } });
    }
    res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' }).status(204).send();
  }),
);

authRouter.post(
  '/logout-all',
  requireAuth,
  asyncHandler(async (req, res) => {
    const revoked = await prisma.refreshToken.updateMany({
      where: { userId: req.user!.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await audit({ action: 'auth.logout_all', entity: 'User', entityId: req.user!.id, after: { revoked: revoked.count }, req });
    res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' }).json({ revoked: revoked.count });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: req.user!.id },
      select: { id: true, name: true, email: true, phone: true, role: true, loyaltyPoints: true, createdAt: true },
    });
    const upcoming = await prisma.booking.count({ where: { userId: user.id, status: { in: ['PENDING', 'CONFIRMED'] }, startsAt: { gte: new Date() } } });
    res.json({ user: { ...user, upcomingBookings: upcoming } });
  }),
);
