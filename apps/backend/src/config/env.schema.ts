import { z } from 'zod';

const csv = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url()).min(1));

/**
 * Configuración validada al arrancar (doce factores: todo por variables de entorno).
 * Si falta una variable obligatoria la aplicación no arranca.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    CORS_ORIGINS: csv,
    BODY_LIMIT_BYTES: z.coerce.number().int().positive().default(1_048_576),
    DATABASE_URL: z.url().refine((url) => /^postgres(ql)?:\/\//.test(url), {
      error: 'Debe ser una URL postgres://',
    }),
    REDIS_URL: z.url().refine((url) => /^rediss?:\/\//.test(url), {
      error: 'Debe ser una URL redis:// o rediss://',
    }),
    // Comprobación de contraseñas filtradas con Have I Been Pwned (k-anonimato).
    HIBP_ENABLED: z.stringbool().default(true),
    // URL pública del frontend: base de los enlaces que se envían por email.
    APP_URL: z.url().default('http://localhost:4200'),
    // SMTP (Mailpit en desarrollo). Sin SMTP_URL, fuera de producción los emails van al log.
    SMTP_URL: z
      .url()
      .refine((url) => /^smtps?:\/\//.test(url), { error: 'Debe ser una URL smtp:// o smtps://' })
      .optional(),
    MAIL_FROM: z.string().min(3).default('Gestocolecciones <no-reply@gestocolecciones.local>'),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.SMTP_URL !== undefined, {
    path: ['SMTP_URL'],
    error: 'Obligatoria en producción',
  });

export type AppConfig = z.infer<typeof envSchema>;

export const APP_CONFIG = Symbol('AppConfig');

export class InvalidConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Configuración no válida:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'InvalidConfigError';
  }
}

/** Valida el entorno; el mensaje nunca incluye los valores, solo los nombres de variable. */
export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new InvalidConfigError(
      parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    );
  }
  return parsed.data;
}
