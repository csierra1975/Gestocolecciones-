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

export const userRoleSchema = z.enum(['user', 'moderator', 'admin']);
export type UserRole = z.infer<typeof userRoleSchema>;

/** POST /auth/login. */
export const loginRequestSchema = z.strictObject({ email, password });
export type LoginRequest = z.infer<typeof loginRequestSchema>;

/** GET /me: la cuenta autenticada. */
export const currentUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: userRoleSchema,
  locale: localeSchema,
  emailVerified: z.boolean(),
});
export type CurrentUser = z.infer<typeof currentUserSchema>;

/**
 * Respuesta de POST /auth/login y POST /auth/refresh. El refresh token no viaja en el
 * cuerpo: va en una cookie HttpOnly limitada a /api/v1/auth.
 */
export const sessionResponseSchema = z.object({
  accessToken: z.string(),
  tokenType: z.literal('Bearer'),
  expiresAt: z.iso.datetime(),
  user: currentUserSchema,
});
export type SessionResponse = z.infer<typeof sessionResponseSchema>;

/** Cookie y cabecera del token anti-CSRF de doble envío (los nombres que usa Angular). */
export const XSRF_COOKIE = 'XSRF-TOKEN';
export const XSRF_HEADER = 'X-XSRF-TOKEN';

/** POST /auth/password/forgot: responde 202 sin cuerpo, exista o no la cuenta. */
export const forgotPasswordRequestSchema = z.strictObject({ email });
export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;

/** POST /auth/password/reset: 204, o 400 con `invalid_token` o un error de contraseña. */
export const resetPasswordRequestSchema = z.strictObject({ token, password });
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;
