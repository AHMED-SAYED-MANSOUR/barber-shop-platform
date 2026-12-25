import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  ADMIN_SESSION_HOURS: z.coerce.number().int().positive().default(12),
  MAX_ACTIVE_BOOKINGS: z.coerce.number().int().positive().default(2),
  APP_ORIGIN: z.string().default('http://localhost:5173'),
  SHOP_TZ: z.string().default('Africa/Cairo'),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().default('Fade & Blade <onboarding@resend.dev>'),
  SHOP_NOTIFY_EMAIL: z.string().optional(),
  FIELD_ENCRYPTION_KEY: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  throw new Error(`Invalid environment configuration - ${issues}`);
}

export const config = {
  ...parsed.data,
  isTest: parsed.data.NODE_ENV === 'test',
  isProd: parsed.data.NODE_ENV === 'production',
};
