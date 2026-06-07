import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default('7d'),
  // Rate limiting
  RATE_LIMIT_API: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_API_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MESSAGING: z.coerce.number().int().positive().default(20),
  RATE_LIMIT_MESSAGING_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error('Invalid environment variables:');
  console.error(result.error.format());
  process.exit(1);
}

export const env = result.data;
export type Env = typeof env;
