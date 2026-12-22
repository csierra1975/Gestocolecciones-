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

export const userRoleSchema = z.enum(['user', 'moderator', 'admin', 'superadmin']);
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

/**
 * Respuesta de POST /auth/login cuando la cuenta tiene verificación en dos pasos: todavía no
 * hay sesión. El cliente manda `mfaToken` y el código a POST /auth/login/mfa.
 */
export const mfaChallengeResponseSchema = z.object({
  mfaRequired: z.literal(true),
  mfaToken: z.string(),
  expiresAt: z.iso.datetime(),
});
export type MfaChallengeResponse = z.infer<typeof mfaChallengeResponseSchema>;

/** POST /auth/login: la sesión, o el reto del segundo factor. */
export const loginResponseSchema = z.union([sessionResponseSchema, mfaChallengeResponseSchema]);
export type LoginResponse = z.infer<typeof loginResponseSchema>;

/** Código TOTP (6 dígitos) o de recuperación (`ABCD-EFGH-JKMN`); se admiten espacios. */
export const secondFactorCode = z.string().trim().min(6).max(32);

/** POST /auth/login/mfa: 200 con la sesión, 400 `invalid_code` o 401 `mfa_challenge_expired`. */
export const mfaLoginRequestSchema = z.strictObject({ mfaToken: token, code: secondFactorCode });
export type MfaLoginRequest = z.infer<typeof mfaLoginRequestSchema>;

/** GET /me/two-factor. */
export const twoFactorStatusSchema = z.object({
  totpEnabled: z.boolean(),
  recoveryCodesRemaining: z.number().int().min(0),
});
export type TwoFactorStatus = z.infer<typeof twoFactorStatusSchema>;

/** POST /me/two-factor/totp/setup: pide la contraseña actual. */
export const totpSetupRequestSchema = z.strictObject({ password });
export type TotpSetupRequest = z.infer<typeof totpSetupRequestSchema>;

/** El secreto en claro solo viaja en esta respuesta, para escanearlo o teclearlo. */
export const totpSetupResponseSchema = z.object({
  secret: z.string(),
  provisioningUri: z.string(),
});
export type TotpSetupResponse = z.infer<typeof totpSetupResponseSchema>;

/** Confirmar el alta, desactivar o renovar los códigos de recuperación. */
export const twoFactorCodeRequestSchema = z.strictObject({ code: secondFactorCode });
export type TwoFactorCodeRequest = z.infer<typeof twoFactorCodeRequestSchema>;

/** Los códigos de recuperación en claro: solo se muestran una vez. */
export const recoveryCodesResponseSchema = z.object({ recoveryCodes: z.array(z.string()) });
export type RecoveryCodesResponse = z.infer<typeof recoveryCodesResponseSchema>;

/** Cookie y cabecera del token anti-CSRF de doble envío (los nombres que usa Angular). */
export const XSRF_COOKIE = 'XSRF-TOKEN';
export const XSRF_HEADER = 'X-XSRF-TOKEN';

/** POST /auth/password/forgot: responde 202 sin cuerpo, exista o no la cuenta. */
export const forgotPasswordRequestSchema = z.strictObject({ email });
export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;

/** POST /auth/password/reset: 204, o 400 con `invalid_token` o un error de contraseña. */
export const resetPasswordRequestSchema = z.strictObject({ token, password });
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;

// --- Passkeys (WebAuthn, ADR 064) ---

const base64url = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .regex(/^[A-Za-z0-9_-]+$/);

/**
 * Respuesta de `navigator.credentials.create()` o `.get()` serializada como JSON (lo que da
 * `@simplewebauthn/browser`). Arriba es estricta; dentro de `response` se ignoran los campos
 * que algunos navegadores añaden y que el servidor no usa.
 */
const publicKeyCredentialSchema = <Shape extends z.ZodRawShape>(response: Shape) =>
  z.strictObject({
    id: base64url(1024),
    rawId: base64url(1024),
    type: z.literal('public-key'),
    authenticatorAttachment: z.enum(['platform', 'cross-platform']).optional(),
    clientExtensionResults: z.record(z.string(), z.unknown()),
    response: z.object(response),
  });

export const passkeyRegistrationCredentialSchema = publicKeyCredentialSchema({
  clientDataJSON: base64url(4096),
  attestationObject: base64url(16_384),
  transports: z.array(z.string().max(32)).max(8).optional(),
});

export const passkeyAuthenticationCredentialSchema = publicKeyCredentialSchema({
  clientDataJSON: base64url(4096),
  authenticatorData: base64url(4096),
  signature: base64url(1024),
  userHandle: base64url(1024).optional(),
});

/** Reto de una ceremonia WebAuthn: `options` va tal cual a `@simplewebauthn/browser`. */
export const passkeyCeremonySchema = z.object({
  challengeId: z.string(),
  options: z.record(z.string(), z.unknown()),
});
export type PasskeyCeremony = z.infer<typeof passkeyCeremonySchema>;

/** POST /me/passkeys/registration/options: pide la contraseña actual. */
/** Con la verificación en dos pasos activa, `code` (TOTP o de recuperación) es obligatorio. */
export const passkeyRegistrationStartSchema = z.strictObject({
  password,
  code: secondFactorCode.optional(),
});
export type PasskeyRegistrationStart = z.infer<typeof passkeyRegistrationStartSchema>;

export const PASSKEY_NAME_MAX_LENGTH = 60;

/** POST /me/passkeys/registration/verify. */
export const passkeyRegistrationFinishSchema = z.strictObject({
  challengeId: token,
  name: z.string().trim().max(PASSKEY_NAME_MAX_LENGTH).default(''),
  credential: passkeyRegistrationCredentialSchema,
});
export type PasskeyRegistrationFinish = z.input<typeof passkeyRegistrationFinishSchema>;

/** POST /auth/passkey/verify: 200 con la sesión o 401 `passkey_login_failed`. */
export const passkeyLoginFinishSchema = z.strictObject({
  challengeId: token,
  credential: passkeyAuthenticationCredentialSchema,
});
export type PasskeyLoginFinish = z.infer<typeof passkeyLoginFinishSchema>;

export const passkeySchema = z.object({
  id: z.string(),
  name: z.string(),
  deviceType: z.enum(['singleDevice', 'multiDevice']),
  backedUp: z.boolean(),
  createdAt: z.iso.datetime(),
  lastUsedAt: z.iso.datetime().nullable(),
});
export type Passkey = z.infer<typeof passkeySchema>;

/** GET /me/passkeys. */
export const passkeyListSchema = z.object({ items: z.array(passkeySchema) });
export type PasskeyList = z.infer<typeof passkeyListSchema>;

/** Proveedores de login social (ADR 078). */
export const oauthProviderSchema = z.enum(['google']);
export type OAuthProvider = z.infer<typeof oauthProviderSchema>;

/** GET /auth/oauth/providers: los configurados en este despliegue. */
export const oauthProvidersResponseSchema = z.object({ providers: z.array(oauthProviderSchema) });
export type OAuthProvidersResponse = z.infer<typeof oauthProvidersResponseSchema>;

/** POST /auth/oauth/{provider}/start: el idioma es el de la cuenta si se crea. */
export const oauthStartRequestSchema = z.strictObject({ locale: localeSchema.default('es') });
export type OAuthStartRequest = z.input<typeof oauthStartRequestSchema>;

/** POST /me/oauth/{provider}/link: la contraseña y, con 2FA activa, también un código. */
export const oauthLinkRequestSchema = z.strictObject({
  password,
  code: secondFactorCode.optional(),
});
export type OAuthLinkRequest = z.infer<typeof oauthLinkRequestSchema>;

/** Respuesta de los inicios de login o vinculación: el navegador va a esa URL. */
export const oauthStartResponseSchema = z.object({ authorizationUrl: z.url() });
export type OAuthStartResponse = z.infer<typeof oauthStartResponseSchema>;

/** POST /auth/oauth/complete: canjea el ticket de la vuelta por la sesión (o el reto 2FA). */
export const oauthCompleteRequestSchema = z.strictObject({ ticket: token });
export type OAuthCompleteRequest = z.infer<typeof oauthCompleteRequestSchema>;

export const oauthIdentitySchema = z.object({
  provider: oauthProviderSchema,
  email: z.string().nullable(),
  linkedAt: z.iso.datetime(),
});
export type OAuthIdentity = z.infer<typeof oauthIdentitySchema>;

/** GET /me/oauth. */
export const oauthIdentityListSchema = z.object({ items: z.array(oauthIdentitySchema) });
export type OAuthIdentityList = z.infer<typeof oauthIdentityListSchema>;

/**
 * Página de la web a la que vuelve la API tras el proveedor. El resultado va en el fragmento
 * (no llega a ningún servidor ni a los logs): `ticket=…`, `linked=google` o
 * `error=<código>&intent=login|link`.
 */
export const OAUTH_RESULT_PATH = '/auth/oauth';
