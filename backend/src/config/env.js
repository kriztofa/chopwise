const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { z } = require('zod');

// Validate environment at boot so misconfiguration fails loudly, not at 2am in prod.
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_ORIGINS: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().url(),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),
  PAYMENT_MODE: z.enum(['test', 'paystack']).default('test'),
  PAYSTACK_SECRET_KEY: z.string().optional().default(''),
  PAYSTACK_PUBLIC_KEY: z.string().optional().default(''),
  PAYSTACK_CALLBACK_URL: z.string().optional().default('http://localhost:5173/checkout/callback'),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  MAIL_MODE: z.enum(['log', 'resend']).default('log'),
  MAIL_FROM: z.string().optional().default('Chopwise <no-reply@example.com>'),
  RESEND_API_KEY: z.string().optional().default(''),
  APP_URL: z.string().url().optional(),
  GEOCODER_URL: z.string().optional().default('https://nominatim.openstreetmap.org'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

const env = parsed.data;

if (env.PAYMENT_MODE === 'paystack' && !env.PAYSTACK_SECRET_KEY) {
  console.error('PAYMENT_MODE=paystack requires PAYSTACK_SECRET_KEY');
  process.exit(1);
}
if (env.NODE_ENV === 'production' && env.PAYMENT_MODE === 'test') {
  console.error('Refusing to start: PAYMENT_MODE=test is not allowed in production');
  process.exit(1);
}

if (env.MAIL_MODE === 'resend' && !env.RESEND_API_KEY) {
  console.error('MAIL_MODE=resend requires RESEND_API_KEY');
  process.exit(1);
}
if (env.NODE_ENV === 'production' && env.MAIL_MODE === 'log') {
  console.error('Refusing to start: MAIL_MODE=log would print password reset links to the logs in production');
  process.exit(1);
}

env.clientOrigins = env.CLIENT_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
env.isProd = env.NODE_ENV === 'production';
env.appUrl = (env.APP_URL ?? env.clientOrigins[0] ?? 'http://localhost:5173').replace(/\/$/, '');

module.exports = env;
