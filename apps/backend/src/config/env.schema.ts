import { z } from 'zod';
import {
  COVER_SCANS_PER_DAY_DEFAULT,
  VOICE_NOTES_PER_DAY_DEFAULT,
} from '@gestocolecciones/contracts';

const csv = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url()).min(1));

/** Valor opcional; vacío cuenta como ausente (`VAR=` en un .env o en Docker Compose). */
const optionalSecret = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);

/** URL opcional; vacía cuenta como ausente, igual que `optionalSecret`. */
const optionalUrl = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.url().optional(),
);

/**
 * Proxies de confianza delante de la API (para la IP real del cliente en logs y rate limiting):
 * `false`, `true` (toda la cadena), un número de saltos o una lista de IPs/CIDR separadas por
 * comas. Obligatoria en producción: un valor por defecto que no coincida con los proxies reales
 * deja a todos con la IP del proxy (y un bloqueo por IP los bloquea a todos) o permite falsear
 * la IP con X-Forwarded-For. Fuera de producción, sin valor, no se confía en ninguno.
 */
const trustProxy = z
  .string()
  .trim()
  .min(1)
  .transform((value): boolean | number | string[] => {
    if (value === 'true' || value === 'false') return value === 'true';
    if (/^\d+$/.test(value)) return Number(value);
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  })
  .refine((value) => typeof value !== 'number' || value >= 1, {
    error: 'Debe ser true, false, un número de saltos (≥ 1) o una lista de IPs/CIDR',
  })
  .optional();

/**
 * Configuración validada al arrancar (doce factores: todo por variables de entorno).
 * Si falta una variable obligatoria la aplicación no arranca.
 */
export const envSchema = z
  .object({
    // Sin valor por defecto: si faltara en un despliegue, arrancaría con los valores de
    // desarrollo (claves efímeras, clave fija para TOTP) sin avisar.
    NODE_ENV: z.enum(['development', 'test', 'production'], {
      error: 'Define NODE_ENV: development, test o production',
    }),
    HOST: z.string().default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    CORS_ORIGINS: csv,
    TRUST_PROXY: trustProxy,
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
    // Claves Ed25519 en PEM (o PEM en base64) para firmar los tokens de acceso. Fuera de
    // producción, si faltan, se genera un par efímero al arrancar.
    JWT_PRIVATE_KEY: z.string().min(1).optional(),
    JWT_PUBLIC_KEY: z.string().min(1).optional(),
    JWT_ISSUER: z.string().min(1).default('gestocolecciones'),
    // Vida del token de acceso: de 1 a 15 minutos (15 por defecto).
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    // Cookies con el atributo Secure. Solo se desactiva en desarrollo sobre http (Safari).
    COOKIE_SECURE: z.stringbool().default(true),
    // Clave AES-256 (32 bytes en base64) con la que se cifran las semillas TOTP (ADR 063).
    // Obligatoria en producción; fuera, si falta, se usa una fija de desarrollo. Si se pierde,
    // la verificación en dos pasos de todas las cuentas deja de funcionar.
    MFA_ENCRYPTION_KEY: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z
        .base64()
        .refine((value) => Buffer.from(value, 'base64').length === 32, {
          error: 'Debe ser una clave de 32 bytes en base64 (openssl rand -base64 32)',
        })
        .optional(),
    ),
    // Cliente OAuth de Google para entrar con Google (ADR 078). Sin ellas no hay login social.
    GOOGLE_CLIENT_ID: optionalSecret,
    GOOGLE_CLIENT_SECRET: optionalSecret,
    // Credenciales de una aplicación de Twitch para IGDB (ADR 028). Sin ellas, el alta
    // asistida queda desactivada y la app sigue con el alta manual.
    IGDB_CLIENT_ID: optionalSecret,
    IGDB_CLIENT_SECRET: optionalSecret,
    // Clave de RAWG (respaldo de IGDB, ADR 028): plan gratuito de 20.000 peticiones al mes.
    // El presupuesto mensual se queda por debajo para no pasarse nunca.
    RAWG_API_KEY: optionalSecret,
    RAWG_MONTHLY_BUDGET: z.coerce.number().int().min(1).max(20_000).default(15_000),
    // «API Read Access Token» de TMDB para las películas (ADR 070). Sin él, las colecciones
    // de películas solo tienen alta manual. TMDB_LANGUAGE es el idioma de títulos y sinopsis.
    TMDB_API_TOKEN: optionalSecret,
    TMDB_LANGUAGE: z
      .string()
      .regex(/^[a-z]{2}-[A-Z]{2}$/)
      .default('es-ES'),
    // Buscadores de cartas (ADR 085): TCGdex para Pokémon y Scryfall para Magic, sin clave. Con
    // `false` solo queda el alta manual. CARDS_LANGUAGE es el idioma preferido; si una carta no
    // existe en él, sale en inglés. Scryfall exige un User-Agent que identifique a la aplicación.
    CARDS_SEARCH_ENABLED: z.stringbool().default(true),
    CARDS_LANGUAGE: z.enum(['es', 'en', 'fr', 'de', 'it', 'pt']).default('es'),
    CARDS_USER_AGENT: z
      .string()
      .regex(/^[\x20-\x7e]{3,200}$/)
      .default('collection-manager/1.0'),
    // Buscador de libros en Open Library (ADR 086), sin clave. Con `false` solo queda el alta
    // manual. BOOKS_LANGUAGE elige entre las ediciones de un libro. Con BOOKS_CONTACT (un correo o
    // una página, que se manda a Open Library en el User-Agent) admite tres veces más peticiones.
    BOOKS_SEARCH_ENABLED: z.stringbool().default(true),
    BOOKS_LANGUAGE: z.enum(['es', 'en', 'fr', 'de', 'it', 'pt']).default('es'),
    BOOKS_CONTACT: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z
        .string()
        .regex(/^[\x21-\x27\x2a-\x7e]{3,200}$/)
        .optional(),
    ),
    // Identificación por foto de la portada (ADR 065): OCR con Tesseract en el servidor.
    // Cada persona puede identificar COVER_SCANS_PER_DAY fotos al día; cada lectura tiene
    // como mucho COVER_OCR_TIMEOUT_MS.
    COVER_SCANS_PER_DAY: z.coerce
      .number()
      .int()
      .min(1)
      .max(500)
      .default(COVER_SCANS_PER_DAY_DEFAULT),
    COVER_OCR_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(60_000).default(15_000),
    // Alta por voz (ADR 072): un servicio compatible con la API de transcripción de OpenAI.
    // SPEECH_API_URL es su base (`http://speaches:8000/v1` para un Whisper propio,
    // `https://api.openai.com/v1`, `https://api.groq.com/openai/v1`); sin ella, el alta por voz
    // queda desactivada. SPEECH_API_KEY solo hace falta en los servicios externos.
    SPEECH_API_URL: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z.url({ protocol: /^https?$/ }).optional(),
    ),
    SPEECH_API_KEY: optionalSecret,
    SPEECH_MODEL: z.string().trim().min(1).max(100).default('whisper-1'),
    SPEECH_LANGUAGE: z
      .string()
      .regex(/^[a-z]{2}$/)
      .default('es'),
    SPEECH_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(20_000),
    VOICE_NOTES_PER_DAY: z.coerce
      .number()
      .int()
      .min(1)
      .max(500)
      .default(VOICE_NOTES_PER_DAY_DEFAULT),
    // Refresco en segundo plano de las fichas del catálogo (BullMQ sobre REDIS_URL). Solo se
    // activa si hay proveedor configurado. Cada pasada pide como mucho BATCH_SIZE fichas.
    METADATA_REFRESH_ENABLED: z.stringbool().default(true),
    METADATA_REFRESH_INTERVAL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    METADATA_REFRESH_MAX_AGE_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    METADATA_REFRESH_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(50),
    // Agregador de noticias (ADR 047): pasada periódica sobre las fuentes que registra un admin.
    NEWS_REFRESH_ENABLED: z.stringbool().default(true),
    NEWS_REFRESH_INTERVAL_MINUTES: z.coerce.number().int().min(5).max(1440).default(60),
    // Avisos de préstamos vencidos (ADR 050): pasada periódica que avisa una vez por préstamo.
    LOANS_REMINDER_ENABLED: z.stringbool().default(true),
    LOANS_REMINDER_INTERVAL_MINUTES: z.coerce.number().int().min(5).max(1440).default(60),
    // Resultados de los retos (ADR 060): pasada periódica que cierra los retos acabados.
    CHALLENGES_RESULTS_ENABLED: z.stringbool().default(true),
    CHALLENGES_RESULTS_INTERVAL_MINUTES: z.coerce.number().int().min(5).max(1440).default(15),
    // Valor de mercado (ADR 062): pasada que toma la instantánea semanal de las estimaciones.
    MARKET_SNAPSHOTS_ENABLED: z.stringbool().default(true),
    MARKET_SNAPSHOTS_INTERVAL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    // Tipos de cambio (ADR 075): descarga periódica de los tipos de referencia del BCE.
    EXCHANGE_RATES_ENABLED: z.stringbool().default(true),
    EXCHANGE_RATES_INTERVAL_HOURS: z.coerce.number().int().min(1).max(48).default(6),
    // Fotos de los ítems (ADR 031). `local`: disco (un volumen montado, nunca el sistema de
    // ficheros efímero del contenedor). `s3`: AWS S3 o cualquier almacenamiento compatible
    // (MinIO, Cloudflare R2, Backblaze B2...).
    MEDIA_STORAGE: z.enum(['local', 's3']).default('local'),
    MEDIA_LOCAL_DIR: z.string().trim().min(1).default('./var/media'),
    // Clave para firmar las URLs del almacenamiento local (≥ 32 caracteres). Fuera de
    // producción, si falta, se genera una efímera al arrancar.
    MEDIA_SIGNING_SECRET: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z.string().min(32).optional(),
    ),
    // Vida de las URLs firmadas de las fotos: de 1 a 60 minutos (5 por defecto).
    MEDIA_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(300),
    // Purga de fotos de ítems borrados (BullMQ sobre REDIS_URL).
    MEDIA_PURGE_ENABLED: z.stringbool().default(true),
    MEDIA_PURGE_INTERVAL_MINUTES: z.coerce.number().int().min(1).max(1440).default(60),
    S3_BUCKET: optionalSecret,
    S3_REGION: z.string().trim().min(1).default('us-east-1'),
    // Solo para servicios compatibles con S3 (p. ej. http://minio:9000).
    S3_ENDPOINT: optionalUrl,
    S3_FORCE_PATH_STYLE: z.stringbool().default(false),
    // Sin claves se usa la cadena de credenciales estándar de AWS (rol de IAM, variables...).
    S3_ACCESS_KEY_ID: optionalSecret,
    S3_SECRET_ACCESS_KEY: optionalSecret,
    // Límite global de peticiones por IP y minuto (los endpoints sensibles tienen el suyo).
    RATE_LIMIT_GLOBAL_PER_MINUTE: z.coerce.number().int().min(1).default(300),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.SMTP_URL !== undefined, {
    path: ['SMTP_URL'],
    error: 'Obligatoria en producción',
  })
  .refine(
    (env) =>
      env.NODE_ENV !== 'production' ||
      (env.JWT_PRIVATE_KEY !== undefined && env.JWT_PUBLIC_KEY !== undefined),
    {
      path: ['JWT_PRIVATE_KEY'],
      error: 'JWT_PRIVATE_KEY y JWT_PUBLIC_KEY obligatorias en producción',
    },
  )
  .refine((env) => env.NODE_ENV !== 'production' || env.MFA_ENCRYPTION_KEY !== undefined, {
    path: ['MFA_ENCRYPTION_KEY'],
    error: 'Obligatoria en producción',
  })
  .refine(
    (env) => (env.GOOGLE_CLIENT_ID === undefined) === (env.GOOGLE_CLIENT_SECRET === undefined),
    { path: ['GOOGLE_CLIENT_ID'], error: 'GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET van juntas' },
  )
  .refine((env) => (env.IGDB_CLIENT_ID === undefined) === (env.IGDB_CLIENT_SECRET === undefined), {
    path: ['IGDB_CLIENT_ID'],
    error: 'IGDB_CLIENT_ID e IGDB_CLIENT_SECRET van juntas',
  })
  .refine((env) => env.MEDIA_STORAGE !== 's3' || env.S3_BUCKET !== undefined, {
    path: ['S3_BUCKET'],
    error: 'Obligatoria con MEDIA_STORAGE=s3',
  })
  .refine(
    (env) =>
      env.NODE_ENV !== 'production' ||
      env.MEDIA_STORAGE !== 'local' ||
      env.MEDIA_SIGNING_SECRET !== undefined,
    { path: ['MEDIA_SIGNING_SECRET'], error: 'Obligatoria en producción con MEDIA_STORAGE=local' },
  )
  .refine(
    (env) => (env.S3_ACCESS_KEY_ID === undefined) === (env.S3_SECRET_ACCESS_KEY === undefined),
    {
      path: ['S3_ACCESS_KEY_ID'],
      error: 'S3_ACCESS_KEY_ID y S3_SECRET_ACCESS_KEY van juntas',
    },
  )
  .refine((env) => env.NODE_ENV !== 'production' || env.TRUST_PROXY !== undefined, {
    path: ['TRUST_PROXY'],
    error: 'Obligatoria en producción: número de proxies delante de la API (1 o 2) o sus IPs',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.COOKIE_SECURE, {
    path: ['COOKIE_SECURE'],
    error: 'Debe ser true en producción',
  })
  .refine(
    (env) =>
      env.SPEECH_API_KEY === undefined ||
      env.SPEECH_API_URL === undefined ||
      env.SPEECH_API_URL.startsWith('https://'),
    {
      path: ['SPEECH_API_URL'],
      error: 'Con SPEECH_API_KEY la URL debe ser https: la clave no puede viajar en claro',
    },
  );

export type AppConfig = z.infer<typeof envSchema>;

/** Valor de `trustProxy` de Fastify según la configuración (ver `TRUST_PROXY`). */
export function resolveTrustProxy(config: AppConfig): boolean | number | string[] {
  return config.TRUST_PROXY ?? false;
}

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
