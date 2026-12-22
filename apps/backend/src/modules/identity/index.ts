// API pública del módulo identity: lo único que otros módulos pueden importar.
export { IdentityModule } from './identity.module.js';
export {
  FindAccountContact,
  type AccountContact,
} from './application/find-account-contact.use-case.js';
export { CheckUserRole } from './application/check-user-role.use-case.js';
export { USER_ROLES, type UserRole, type Locale } from './domain/user.js';
export { ADMIN_ACTION_REPOSITORY } from './application/ports/admin-action-repository.js';
// Puertos que los tests de la aplicación completa sustituyen por fakes.
export { ACCOUNT_MAILER } from './application/ports/account-mailer.js';
export { ACCOUNT_TOKEN_REPOSITORY } from './application/ports/account-token-repository.js';
export { BREACHED_PASSWORD_CHECKER } from './application/ports/breached-password-checker.js';
export { REFRESH_SESSION_REPOSITORY } from './application/ports/refresh-session-repository.js';
export { LOGIN_ATTEMPT_STORE } from './application/ports/login-attempt-store.js';
export { PASSWORD_HASHER } from './application/ports/password-hasher.js';
export { PASSKEY_CHALLENGE_STORE } from './application/ports/passkey-challenge-store.js';
export { PASSKEY_REPOSITORY } from './application/ports/passkey-repository.js';
export { OAUTH_IDENTITY_REPOSITORY } from './application/ports/oauth-identity-repository.js';
export { OAUTH_PROVIDERS } from './application/ports/oauth-provider.js';
export { OAUTH_STATE_STORE } from './application/ports/oauth-state-store.js';
export { RECOVERY_CODE_REPOSITORY } from './application/ports/recovery-code-repository.js';
export { TOTP } from './application/ports/totp.js';
export { TOTP_FACTOR_REPOSITORY } from './application/ports/totp-factor-repository.js';
export { USER_REPOSITORY } from './application/ports/user-repository.js';
export { IDENTITY_OPERATIONS } from './interface/identity.openapi.js';
