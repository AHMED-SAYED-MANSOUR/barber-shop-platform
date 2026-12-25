import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../db.js';
import { asyncHandler, validate } from '../lib/validate.js';
import { badRequest, conflict, unauthorized } from '../lib/errors.js';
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

    // Two real emails leave the building when someone signs up: a welcome with what
    // is running right now, and a note to the shop that a new customer arrived.
    const liveOffers = await prisma.offer.findMany({
      where: { isActive: true, startsAt: { lte: new Date() }, endsAt: { gte: new Date() } },
      orderBy: { endsAt: 'asc' },
      take: 5,
    });
    await prisma.notification.createMany({
      data: [
        {
          userId: user.id,
          channel: 'EMAIL',
          template: 'welcome',
          payload: {
            name: user.name,
            link: `${config.APP_ORIGIN}/book`,
            offers: liveOffers.map((o) => ({ title: o.titleEn, code: o.code, ends: o.endsAt.toISOString().slice(0, 10) })),
          },
        },
        {
          userId: null,
          channel: 'EMAIL',
          template: 'admin_new_signup',
          payload: { name: user.name, email: user.email, phone: user.phone ?? undefined, when: new Date().toISOString() },
        },
      ],
    });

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

/* ------------------------------------------------------------ Google sign-in */

const googleReady = () => Boolean(config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET);
const googleRedirect = () => config.GOOGLE_REDIRECT_URI ?? `${config.APP_ORIGIN}/api/auth/google/callback`;
const STATE_COOKIE = 'barber_oauth_state';

authRouter.get('/providers', (_req, res) => {
  res.json({ google: googleReady() });
});

authRouter.get('/google', (req, res) => {
  if (!googleReady()) {
    throw badRequest('Google sign-in is not configured on this server yet');
  }
  const state = newRefreshToken().token;
  res.cookie(STATE_COOKIE, state, { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/api/auth', maxAge: 10 * 60_000 });
  const params = new URLSearchParams({
    client_id: config.GOOGLE_CLIENT_ID!,
    redirect_uri: googleRedirect(),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

authRouter.get(
  '/google/callback',
  asyncHandler(async (req, res) => {
    if (!googleReady()) throw badRequest('Google sign-in is not configured on this server yet');
    const { code, state, error } = req.query as { code?: string; state?: string; error?: string };
    const expected = req.cookies?.[STATE_COOKIE];
    res.clearCookie(STATE_COOKIE, { path: '/api/auth' });
    if (error) throw badRequest(`Google said no: ${error}`);
    if (!code || !state || !expected || state !== expected) throw badRequest('That sign-in link has expired. Try again.');

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.GOOGLE_CLIENT_ID!,
        client_secret: config.GOOGLE_CLIENT_SECRET!,
        redirect_uri: googleRedirect(),
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) throw badRequest('Google would not complete the sign-in. Try again.');
    const tokens = (await tokenRes.json()) as { id_token?: string };
    const claims = tokens.id_token ? decodeIdToken(tokens.id_token) : null;
    if (!claims?.email) throw badRequest('Google did not send an email address we can use');
    if (claims.email_verified === false) throw badRequest('That Google account has no verified email');

    const email = claims.email.toLowerCase();
    const name = claims.name?.trim() || email.split('@')[0];
    const existing = await prisma.user.findUnique({ where: { email } });
    const user =
      existing ??
      (await prisma.user.create({
        data: { name, email, passwordHash: await hashPassword(newRefreshToken().token), role: 'CUSTOMER', loyaltyPoints: 0 },
      }));
    if (!user.isActive) throw unauthorized('Account is not active');

    const session = await issueSession(user, newFamilyId(), req);
    await audit({ action: 'auth.login.google', entity: 'User', entityId: user.id, req });
    res
      .cookie(REFRESH_COOKIE, session.refreshToken, refreshCookieOptions(session.expiresAt))
      .redirect(`${config.APP_ORIGIN}/account?welcome=google`);
  }),
);

/** The id_token comes straight from Google's token endpoint over TLS, so reading its payload is enough here. */
function decodeIdToken(idToken: string): { email?: string; email_verified?: boolean; name?: string } | null {
  const part = idToken.split('.')[1];
  if (!part) return null;
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as { email?: string; email_verified?: boolean; name?: string };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------- forgotten passwords */

authRouter.post(
  '/forgot-password',
  limiter,
  validate(z.object({ email: z.string().trim().toLowerCase().email() })),
  asyncHandler(async (req, res) => {
    const { email } = req.body as { email: string };
    const user = await prisma.user.findUnique({ where: { email } });
    // Always the same answer, so this cannot be used to find out who has an account.
    if (user && user.isActive) {
      const token = newRefreshToken().token;
      await prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 60 * 60_000) },
      });
      await prisma.notification.create({
        data: {
          userId: user.id,
          channel: 'EMAIL',
          template: 'password_reset',
          payload: { name: user.name, link: `${config.APP_ORIGIN}/reset?token=${token}`, minutes: 60 },
        },
      });
      await audit({ action: 'auth.password.forgot', entity: 'User', entityId: user.id, req });
    }
    res.json({ ok: true });
  }),
);

authRouter.post(
  '/reset-password',
  limiter,
  validate(z.object({ token: z.string().trim().min(10).max(200), password: z.string().min(8, 'Use at least 8 characters').max(128) })),
  asyncHandler(async (req, res) => {
    const { token, password } = req.body as { token: string; password: string };
    const row = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) {
      throw badRequest('That reset link has expired or was already used. Ask for a new one.');
    }
    const passwordHash = await hashPassword(password);
    await prisma.$transaction([
      prisma.user.update({ where: { id: row.userId }, data: { passwordHash } }),
      prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
      // The old password stops working everywhere: every session on every device ends.
      prisma.refreshToken.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await audit({ action: 'auth.password.reset', entity: 'User', entityId: row.userId, req });
    res.json({ ok: true });
  }),
);
