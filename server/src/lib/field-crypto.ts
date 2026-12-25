import crypto from 'node:crypto';
import { config } from '../config.js';

/**
 * Application-level encryption for the personal fields in the database.
 *
 * Values are sealed with AES-256-GCM under FIELD_ENCRYPTION_KEY and stored as
 * `enc:v1:<base64(iv | tag | ciphertext)>`. The same master key derives a
 * separate HMAC key (HKDF) that produces a blind index, so an exact phone
 * number can still be looked up without storing the number itself.
 */
export const CIPHER_PREFIX = 'enc:v1:';

const HKDF_INFO = 'fade-and-blade/blind-index/v1';

type Keys = { data: Buffer; index: Buffer };

function parseKey(raw: string): Buffer {
  const buf = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  if (buf.length !== 32) {
    throw new Error('FIELD_ENCRYPTION_KEY must be 32 bytes: 64 hex characters, or base64 that decodes to 32 bytes');
  }
  return buf;
}

const keys: Keys | null = (() => {
  const raw = config.FIELD_ENCRYPTION_KEY?.trim();
  if (!raw) return null;
  const data = parseKey(raw);
  const index = Buffer.from(crypto.hkdfSync('sha256', data, Buffer.alloc(0), HKDF_INFO, 32));
  return { data, index };
})();

export function fieldEncryptionEnabled(): boolean {
  return keys !== null;
}

export function isEncrypted(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(CIPHER_PREFIX);
}

/** Seal a value. Idempotent, and a no-op when no key is configured. */
export function encryptField<T extends string | null | undefined>(value: T): T {
  if (!keys || typeof value !== 'string' || value === '' || isEncrypted(value)) return value;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keys.data, iv);
  const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const sealed = Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
  return `${CIPHER_PREFIX}${sealed}` as T;
}

/** Open a sealed value. Plain values (written before the key existed) pass through. */
export function decryptField<T extends string | null | undefined>(value: T): T {
  if (!keys || !isEncrypted(value)) return value;
  try {
    const raw = Buffer.from(value.slice(CIPHER_PREFIX.length), 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', keys.data, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8') as T;
  } catch {
    console.error('[crypto] a stored value could not be opened: is FIELD_ENCRYPTION_KEY the key it was written with?');
    return null as T;
  }
}

export function normalisePhone(value: string): string {
  const digits = value.replace(/[^0-9]/g, '');
  return digits === '' ? value.trim().toLowerCase() : digits;
}

/** HMAC of the normalised value: an exact-match lookup key that is useless on its own. */
export function blindIndex(value: string | null | undefined): string | null {
  if (!keys || !value) return null;
  return crypto.createHmac('sha256', keys.index).update(normalisePhone(value)).digest('hex');
}

export function looksLikePhone(value: string): boolean {
  return value.replace(/[^0-9]/g, '').length >= 6;
}
