import { PrismaClient } from '@prisma/client';
import { config } from './config.js';
import { blindIndex, decryptField, encryptField, isEncrypted } from './lib/field-crypto.js';

/**
 * Personal columns stored as ciphertext. Reads are opened on the way out and
 * writes are sealed on the way in, so no route handler has to remember.
 */
const ENCRYPTED_FIELDS: Record<string, string[]> = {
  User: ['phone'],
  Booking: ['customerPhone', 'notes'],
  QueueEntry: ['phone', 'note'],
};

type Row = Record<string, unknown>;

function unwrap(value: unknown): { plain: string | null; isSet: boolean } {
  if (typeof value === 'string') return { plain: value, isSet: true };
  if (value === null) return { plain: null, isSet: true };
  if (value && typeof value === 'object' && 'set' in (value as Row)) {
    const set = (value as Row).set;
    return { plain: typeof set === 'string' ? set : null, isSet: true };
  }
  return { plain: null, isSet: false };
}

function sealRow(model: string, row: unknown) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return;
  const record = row as Row;
  for (const field of ENCRYPTED_FIELDS[model] ?? []) {
    if (!(field in record)) continue;
    const { plain, isSet } = unwrap(record[field]);
    if (!isSet) continue;
    const sealed = encryptField(plain);
    const current = record[field];
    record[field] = current && typeof current === 'object' && 'set' in (current as Row)
      ? { ...(current as Row), set: sealed }
      : sealed;
    if (model === 'User' && field === 'phone') {
      record.phoneIndex = blindIndex(plain);
    }
  }
}

function sealWrite(model: string, data: unknown) {
  if (Array.isArray(data)) {
    for (const row of data) sealRow(model, row);
    return;
  }
  if (!data || typeof data !== 'object') return;
  const record = data as Row;
  // upsert carries two payloads
  if ('create' in record || 'update' in record) {
    sealRow(model, record.create);
    sealRow(model, record.update);
    return;
  }
  sealRow(model, record);
}

function isPlainObject(value: object) {
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Open every sealed string in a result, however deeply it is nested. */
function openDeep<T>(value: T): T {
  if (typeof value === 'string') return (isEncrypted(value) ? decryptField(value) : value) as T;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) value[i] = openDeep(value[i]);
    return value;
  }
  if (!value || typeof value !== 'object') return value;
  if (!isPlainObject(value as object)) return value;
  const record = value as Row;
  for (const key of Object.keys(record)) record[key] = openDeep(record[key]);
  return value;
}

const base = new PrismaClient({
  log: config.isTest ? [] : ['warn', 'error'],
});

/**
 * Prisma extension: seal the personal columns on the way in, open them on the
 * way out. Applied to every model call, including calls inside a transaction.
 */
export const prisma = base.$extends({
  query: {
    $allModels: {
      async $allOperations({ model, args, query }) {
        const target = args as Record<string, unknown> | undefined;
        if (model && ENCRYPTED_FIELDS[model] && target && 'data' in target) {
          sealWrite(model, target.data);
        }
        const result = await query(args as never);
        return openDeep(result);
      },
    },
  },
});
