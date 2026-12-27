import { z } from 'zod';

try {
  process.loadEnvFile();
} catch {
  // No .env file: use the real environment and the defaults below.
}

const optional = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  // The database keeps the name from before the app became DevTasks, so existing accounts carry over.
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/trackhire'),
  WEB_URL: z
    .url()
    .default('http://localhost:3000')
    .transform((url) => url.replace(/\/+$/, '')),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  SMTP_HOST: optional,
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: optional,
  SMTP_PASS: optional,
  MAIL_FROM: z.string().default('DevTasks <no-reply@devtasks.local>'),
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid environment settings:\n${z.prettifyError(parsed.error)}`);
}

export const config = {
  ...parsed.data,
  isProduction: parsed.data.NODE_ENV === 'production',
};
