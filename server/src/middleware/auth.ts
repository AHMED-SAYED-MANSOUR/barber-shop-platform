import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@prisma/client';
import { verifyAccessToken } from '../lib/tokens.js';
import { AppError } from '../lib/errors.js';
import { prisma } from '../db.js';

function readBearer(req: Request) {
  const header = req.get('authorization');
  if (!header?.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim();
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = readBearer(req);
    if (!token) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    try {
      const payload = verifyAccessToken(token);
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, role: true, email: true, isActive: true },
      });
      if (!user || !user.isActive) throw new AppError(401, 'UNAUTHORIZED', 'Account is not active');
      req.user = { id: user.id, role: user.role, email: user.email };
      next();
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired access token');
    }
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = readBearer(req);
  if (!token) return next();
  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, role: payload.role, email: payload.email };
  } catch {
    /* anonymous */
  }
  next();
}

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    if (!roles.includes(req.user.role)) return next(new AppError(403, 'FORBIDDEN', 'This action needs a higher role'));
    next();
  };
