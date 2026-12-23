import { Router, type Response } from 'express';
import { z } from 'zod';
import { DateTime } from 'luxon';
import { prisma } from '../db.js';
import { asyncHandler, validate } from '../lib/validate.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { SHOP_TZ } from '../lib/time.js';

export const queueRouter = Router();

/** Open streams, so a change in the queue reaches every waiting screen at once. */
const listeners = new Set<Response>();

export function broadcastQueue() {
  for (const res of listeners) {
    try {
      res.write('event: queue\ndata: {}\n\n');
    } catch {
      listeners.delete(res);
    }
  }
}

const shopDayStart = () => DateTime.now().setZone(SHOP_TZ).startOf('day').toUTC().toJSDate();

export async function queueSnapshot() {
  const [entries, services] = await Promise.all([
    prisma.queueEntry.findMany({
      where: { joinedAt: { gte: shopDayStart() } },
      orderBy: { joinedAt: 'asc' },
      include: { service: { select: { nameEn: true, durationMinutes: true } } },
    }),
    prisma.service.findMany({ where: { isActive: true }, select: { id: true, nameEn: true, durationMinutes: true } }),
  ]);

  const waiting = entries.filter((e) => e.status === 'WAITING');
  const serving = entries.find((e) => e.status === 'IN_SERVICE') ?? null;
  const called = entries.find((e) => e.status === 'CALLED') ?? null;
  // Wait is honest arithmetic: people ahead of you, times the average length of
  // the services actually in the queue today (or 30 minutes when it is empty).
  const lengths = entries.filter((e) => e.service).map((e) => e.service!.durationMinutes);
  const averageMinutes = lengths.length ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length) : 30;
  const doneToday = entries.filter((e) => e.status === 'DONE').length;

  const queue = waiting.map((e, index) => ({
    ticket: e.ticket,
    name: e.name.split(' ')[0],
    service: e.service?.nameEn ?? 'Any service',
    waitingSince: e.joinedAt,
    ahead: index,
    estimatedMinutes: index * averageMinutes + (serving ? averageMinutes : 0),
  }));

  return {
    open: true,
    nowServing: serving ? { ticket: serving.ticket, name: serving.name.split(' ')[0], service: serving.service?.nameEn ?? 'Any service' } : null,
    calledNext: called ? { ticket: called.ticket, name: called.name.split(' ')[0] } : null,
    waitingCount: waiting.length,
    doneToday,
    averageMinutes,
    estimatedForNewArrival: (waiting.length + (serving ? 1 : 0)) * averageMinutes,
    queue,
    services: services.map((s) => ({ id: s.id, name: s.nameEn, minutes: s.durationMinutes })),
    updatedAt: new Date().toISOString(),
  };
}

queueRouter.get('/', asyncHandler(async (_req, res) => res.json(await queueSnapshot())));

queueRouter.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  res.write('retry: 4000\n\n');
  listeners.add(res);
  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      listeners.delete(res);
    }
  }, 25000);
  req.on('close', () => {
    clearInterval(keepAlive);
    listeners.delete(res);
  });
});

queueRouter.post(
  '/join',
  validate(z.object({
    name: z.string().trim().min(2).max(60),
    phone: z.string().trim().max(20).optional(),
    serviceId: z.string().uuid().optional(),
  })),
  asyncHandler(async (req, res) => {
    const { name, phone, serviceId } = req.body as { name: string; phone?: string; serviceId?: string };
    const last = await prisma.queueEntry.findFirst({
      where: { joinedAt: { gte: shopDayStart() } },
      orderBy: { ticket: 'desc' },
      select: { ticket: true },
    });
    const entry = await prisma.queueEntry.create({
      data: { ticket: (last?.ticket ?? 0) + 1, name, phone: phone ?? null, serviceId: serviceId ?? null },
    });
    broadcastQueue();
    const snap = await queueSnapshot();
    const position = snap.queue.findIndex((q) => q.ticket === entry.ticket);
    res.status(201).json({ entry: { ticket: entry.ticket, id: entry.id }, position, estimatedMinutes: position < 0 ? 0 : snap.queue[position].estimatedMinutes });
  }),
);

const ADMIN_TRANSITIONS: Record<string, { from: string[]; to: 'CALLED' | 'IN_SERVICE' | 'DONE' | 'CANCELLED'; stamp?: 'calledAt' | 'startedAt' | 'finishedAt' }> = {
  call: { from: ['WAITING'], to: 'CALLED', stamp: 'calledAt' },
  start: { from: ['CALLED', 'WAITING'], to: 'IN_SERVICE', stamp: 'startedAt' },
  done: { from: ['IN_SERVICE', 'CALLED'], to: 'DONE', stamp: 'finishedAt' },
  cancel: { from: ['WAITING', 'CALLED'], to: 'CANCELLED', stamp: 'finishedAt' },
};

export const queueAdminRouter = Router();

queueAdminRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const entries = await prisma.queueEntry.findMany({
      where: { joinedAt: { gte: shopDayStart() } },
      orderBy: { joinedAt: 'asc' },
      include: { service: { select: { nameEn: true } } },
    });
    res.json({
      entries: entries.map((e) => ({
        id: e.id, ticket: e.ticket, name: e.name, phone: e.phone, status: e.status,
        service: e.service?.nameEn ?? null, joinedAt: e.joinedAt, calledAt: e.calledAt, startedAt: e.startedAt, finishedAt: e.finishedAt,
      })),
      snapshot: await queueSnapshot(),
    });
  }),
);

queueAdminRouter.post(
  '/',
  validate(z.object({
    name: z.string().trim().min(2).max(60),
    phone: z.string().trim().max(20).optional(),
    serviceId: z.string().uuid().optional(),
    note: z.string().trim().max(200).optional(),
  })),
  asyncHandler(async (req, res) => {
    const { name, phone, serviceId, note } = req.body as { name: string; phone?: string; serviceId?: string; note?: string };
    const last = await prisma.queueEntry.findFirst({
      where: { joinedAt: { gte: shopDayStart() } },
      orderBy: { ticket: 'desc' },
      select: { ticket: true },
    });
    const entry = await prisma.queueEntry.create({
      data: { ticket: (last?.ticket ?? 0) + 1, name, phone: phone ?? null, serviceId: serviceId ?? null, note: note ?? null },
    });
    broadcastQueue();
    res.status(201).json({ entry: { id: entry.id, ticket: entry.ticket } });
  }),
);

queueAdminRouter.post(
  '/:id/:action',
  validate(z.object({ id: z.string().uuid(), action: z.enum(['call', 'start', 'done', 'cancel']) }), 'params'),
  asyncHandler(async (req, res) => {
    const { id, action } = req.params as { id: string; action: keyof typeof ADMIN_TRANSITIONS };
    const rule = ADMIN_TRANSITIONS[action];
    const entry = await prisma.queueEntry.findUnique({ where: { id } });
    if (!entry) throw notFound('Queue entry not found');
    if (!rule.from.includes(entry.status)) throw conflict(`Ticket ${entry.ticket} is ${entry.status.toLowerCase()}, so it cannot be moved to ${rule.to.toLowerCase()}`);
    if (rule.to === 'IN_SERVICE') {
      const busy = await prisma.queueEntry.findFirst({ where: { status: 'IN_SERVICE', id: { not: id } } });
      if (busy) throw conflict(`Ticket ${busy.ticket} is still in the chair. Finish it first.`);
    }
    const data: Record<string, unknown> = { status: rule.to };
    if (rule.stamp) data[rule.stamp] = new Date();
    const updated = await prisma.queueEntry.update({ where: { id }, data });
    broadcastQueue();
    res.json({ entry: { id: updated.id, ticket: updated.ticket, status: updated.status } });
  }),
);
