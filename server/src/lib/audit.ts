import type { Request } from 'express';
import { prisma } from '../db.js';

type AuditInput = {
  action: string;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  actorId?: string | null;
  actorRole?: 'CUSTOMER' | 'STAFF' | 'ADMIN' | null;
  req?: Request;
};

/** Audit writes must never break the business transaction they describe. */
export async function audit(input: AuditInput) {
  try {
    await prisma.auditLog.create({
      data: {
        action: input.action,
        entity: input.entity,
        entityId: input.entityId ?? null,
        before: (input.before ?? null) as never,
        after: (input.after ?? null) as never,
        actorId: input.actorId ?? input.req?.user?.id ?? null,
        actorRole: (input.actorRole ?? input.req?.user?.role ?? null) as never,
        ip: input.req?.ip ?? null,
        userAgent: input.req?.get('user-agent') ?? null,
      },
    });
  } catch (err) {
    console.error('[audit] failed to write entry', input.action, err);
  }
}
