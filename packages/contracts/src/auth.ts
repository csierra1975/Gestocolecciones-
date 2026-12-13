import * as z from 'zod';

/** Idiomas de la interfaz y de los emails. */
export const localeSchema = z.enum(['es', 'en']);
export type Locale = z.infer<typeof localeSchema>;

// Límites generosos de transporte: las reglas de negocio (12-128 caracteres, formato del
// email) las aplica el backend y responde con códigos de error que traduce el frontend.
const email = z.string().trim().min(1).max(254);
const password = z.string().min(1).max(1024);
const token = z.string().min(16).max(256);

/** POST /auth/register: responde 202 sin cuerpo, exista o no ya la cuenta. */
export const registerRequestSchema = z.strictObject({
  email,
  password,
  locale: localeSchema.default('es'),
});
export type RegisterRequest = z.input<typeof registerRequestSchema>;

/** POST /auth/verify-email: responde 204 o 400 con código `invalid_token`. */
export const verifyEmailRequestSchema = z.strictObject({ token });
export type VerifyEmailRequest = z.infer<typeof verifyEmailRequestSchema>;

/** POST /auth/verify-email/resend: responde 202 sin cuerpo, exista o no la cuenta. */
export const resendVerificationRequestSchema = z.strictObject({ email });
export type ResendVerificationRequest = z.infer<typeof resendVerificationRequestSchema>;
