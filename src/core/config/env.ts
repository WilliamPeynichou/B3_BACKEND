import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8888),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),
  CORS_ORIGIN: z.string().optional(),

  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().int().default(3306),
  DB_USER: z.string().min(1, 'DB_USER requis'),
  DB_PASS: z.string().default(''),
  DB_NAME: z.string().min(1, 'DB_NAME requis'),

  JWT_SECRET: z.string().min(16, 'JWT_SECRET : 16 caractères minimum'),
  JWT_REFRESH_SECRET: z.string().min(16).optional(),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().min(1).default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).default(5),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),

  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  APP_URL: z.string().default('http://localhost:8888'),

  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().min(1).default(20),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  UPLOAD_DIR: z.string().default('images'),
});

export type Env = z.infer<typeof schema>;

/** Valide l'environnement une seule fois au démarrage : une erreur de config ne doit jamais apparaître en pleine requête. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues.map(issue => `  - ${issue.path.join('.')}: ${issue.message}`).join('\n');
    throw new Error(`Configuration invalide :\n${details}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === 'production') {
    if (!env.CORS_ORIGIN) throw new Error('Configuration invalide : CORS_ORIGIN est obligatoire en production');
    if (env.JWT_SECRET.startsWith('change-me')) throw new Error('Configuration invalide : remplacer JWT_SECRET par un secret aléatoire en production');
    if (!env.JWT_REFRESH_SECRET) throw new Error('Configuration invalide : JWT_REFRESH_SECRET est obligatoire en production');
  }
  return env;
}
