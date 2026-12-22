import { createHash } from 'node:crypto';
import { Logger, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import type { Redis } from 'ioredis';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { REDIS } from '../../infrastructure/redis/redis.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  EMAIL_SENDER,
  type EmailSender,
} from '../../shared-kernel/application/ports/email-sender.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import { CheckUserRole } from './application/check-user-role.use-case.js';
import { EmailVerificationIssuer } from './application/email-verification-issuer.js';
import { FindAccountContact } from './application/find-account-contact.use-case.js';
import { GetCurrentUser } from './application/get-current-user.use-case.js';
import { LogIn } from './application/log-in.use-case.js';
import { LoginThrottle } from './application/login-throttle.js';
import {
  LOGIN_ATTEMPT_STORE,
  type LoginAttemptStore,
} from './application/ports/login-attempt-store.js';
import { LogOut } from './application/log-out.use-case.js';
import {
  ACCESS_TOKEN_ISSUER,
  ACCESS_TOKEN_VERIFIER,
  type AccessTokenIssuer,
} from './application/ports/access-token.js';
import {
  REFRESH_SESSION_REPOSITORY,
  type RefreshSessionRepository,
} from './application/ports/refresh-session-repository.js';
import { RefreshUserSession } from './application/refresh-session.use-case.js';
import { SessionIssuer } from './application/session-issuer.js';
import { NewPasswordValidator } from './application/new-password-validator.js';
import { ACCOUNT_MAILER, type AccountMailer } from './application/ports/account-mailer.js';
import {
  ACCOUNT_TOKEN_REPOSITORY,
  type AccountTokenRepository,
} from './application/ports/account-token-repository.js';
import {
  BREACHED_PASSWORD_CHECKER,
  type BreachedPasswordChecker,
} from './application/ports/breached-password-checker.js';
import {
  OPAQUE_TOKEN_GENERATOR,
  type OpaqueTokenGenerator,
} from './application/ports/opaque-token-generator.js';
import { PASSWORD_HASHER, type PasswordHasher } from './application/ports/password-hasher.js';
import { USER_REPOSITORY, type UserRepository } from './application/ports/user-repository.js';
import { RegisterUser } from './application/register-user.use-case.js';
import { RequestPasswordReset } from './application/request-password-reset.use-case.js';
import { ResetPassword } from './application/reset-password.use-case.js';
import { ResendEmailVerification } from './application/resend-email-verification.use-case.js';
import { VerifyEmail } from './application/verify-email.use-case.js';
import { Argon2PasswordHasher } from './infrastructure/argon2-password-hasher.js';
import { RedisLoginAttemptStore } from './infrastructure/redis-login-attempt-store.js';
import { CryptoOpaqueTokenGenerator } from './infrastructure/crypto-opaque-token-generator.js';
import { DisabledBreachedPasswordChecker } from './infrastructure/disabled-breached-password-checker.js';
import { TemplatedAccountMailer } from './infrastructure/email/templated-account-mailer.js';
import { HibpBreachedPasswordChecker } from './infrastructure/hibp-breached-password-checker.js';
import { DrizzleAccountTokenRepository } from './infrastructure/persistence/drizzle-account-token-repository.js';
import {
  generateAccessTokenKeys,
  importAccessTokenKeys,
  JoseAccessTokens,
} from './infrastructure/jose-access-tokens.js';
import { DrizzleRefreshSessionRepository } from './infrastructure/persistence/drizzle-refresh-session-repository.js';
import { DrizzleUserRepository } from './infrastructure/persistence/drizzle-user-repository.js';
import { AuthController, COOKIE_SETTINGS } from './interface/auth.controller.js';
import { TwoFactorController } from './interface/two-factor.controller.js';
import { PasskeysController } from './interface/passkeys.controller.js';
import { DeletePasskey } from './application/delete-passkey.use-case.js';
import { FinishPasskeyLogin } from './application/finish-passkey-login.use-case.js';
import { FinishPasskeyRegistration } from './application/finish-passkey-registration.use-case.js';
import { ListPasskeys } from './application/list-passkeys.use-case.js';
import { StartPasskeyLogin } from './application/start-passkey-login.use-case.js';
import { StartPasskeyRegistration } from './application/start-passkey-registration.use-case.js';
import {
  PASSKEY_CHALLENGE_STORE,
  type PasskeyChallengeStore,
} from './application/ports/passkey-challenge-store.js';
import {
  PASSKEY_REPOSITORY,
  type PasskeyRepository,
} from './application/ports/passkey-repository.js';
import { WEB_AUTHN, type WebAuthn } from './application/ports/web-authn.js';
import { DrizzlePasskeyRepository } from './infrastructure/persistence/drizzle-passkey-repository.js';
import { RedisPasskeyChallengeStore } from './infrastructure/redis-passkey-challenge-store.js';
import { SimpleWebAuthn } from './infrastructure/simple-web-authn.js';
import { CompleteMfaLogin } from './application/complete-mfa-login.use-case.js';
import { ConfirmTotpEnrollment } from './application/confirm-totp-enrollment.use-case.js';
import { DisableTotp } from './application/disable-totp.use-case.js';
import { GetTwoFactorStatus } from './application/get-two-factor-status.use-case.js';
import { MfaChallengeIssuer } from './application/mfa-challenge-issuer.js';
import { RecoveryCodeIssuer } from './application/recovery-code-issuer.js';
import { RegenerateRecoveryCodes } from './application/regenerate-recovery-codes.use-case.js';
import { SecondFactorVerifier } from './application/second-factor-verifier.js';
import { StartTotpEnrollment } from './application/start-totp-enrollment.use-case.js';
import { PasswordConfirmation } from './application/password-confirmation.js';
import { TwoFactorGuard } from './application/two-factor-guard.js';
import {
  RECOVERY_CODE_GENERATOR,
  type RecoveryCodeGenerator,
} from './application/ports/recovery-code-generator.js';
import {
  RECOVERY_CODE_REPOSITORY,
  type RecoveryCodeRepository,
} from './application/ports/recovery-code-repository.js';
import { SECRET_CIPHER, type SecretCipher } from './application/ports/secret-cipher.js';
import { TOTP, type Totp } from './application/ports/totp.js';
import {
  TOTP_FACTOR_REPOSITORY,
  type TotpFactorRepository,
} from './application/ports/totp-factor-repository.js';
import { AesGcmSecretCipher } from './infrastructure/aes-gcm-secret-cipher.js';
import { CryptoRecoveryCodeGenerator } from './infrastructure/crypto-recovery-code-generator.js';
import { DrizzleRecoveryCodeRepository } from './infrastructure/persistence/drizzle-recovery-code-repository.js';
import { DrizzleTotpFactorRepository } from './infrastructure/persistence/drizzle-totp-factor-repository.js';
import { Rfc6238Totp } from './infrastructure/rfc6238-totp.js';
import { CompleteOAuthLogin } from './application/complete-oauth-login.use-case.js';
import { HandleOAuthCallback } from './application/handle-oauth-callback.use-case.js';
import { ListOAuthIdentities } from './application/list-oauth-identities.use-case.js';
import { ListOAuthProviders } from './application/list-oauth-providers.use-case.js';
import { OAuthFlowStarter } from './application/oauth-flow-starter.js';
import { OAuthProviders } from './application/oauth-providers.js';
import {
  OAUTH_IDENTITY_REPOSITORY,
  type OAuthIdentityRepository,
} from './application/ports/oauth-identity-repository.js';
import { OAUTH_PROVIDERS, type OAuthProvider } from './application/ports/oauth-provider.js';
import { OAUTH_STATE_STORE, type OAuthStateStore } from './application/ports/oauth-state-store.js';
import { StartOAuthLink } from './application/start-oauth-link.use-case.js';
import { StartOAuthLogin } from './application/start-oauth-login.use-case.js';
import { UnlinkOAuthIdentity } from './application/unlink-oauth-identity.use-case.js';
import { GoogleOAuthProvider } from './infrastructure/google-oauth-provider.js';
import { DrizzleOAuthIdentityRepository } from './infrastructure/persistence/drizzle-oauth-identity-repository.js';
import { RedisOAuthStateStore } from './infrastructure/redis-oauth-state-store.js';
import { OAUTH_APP_URL, OAuthController } from './interface/oauth.controller.js';
import { OAuthIdentitiesController } from './interface/oauth-identities.controller.js';
import { AdminAuditModule } from './admin-audit.module.js';
import { ChangeUserRole } from './application/change-user-role.use-case.js';
import { GetAccessOverview } from './application/get-access-overview.use-case.js';
import { GrantRole } from './application/grant-role.use-case.js';
import {
  ADMIN_ACTION_REPOSITORY,
  type AdminActionRepository,
} from './application/ports/admin-action-repository.js';
import { AccessController } from './interface/access.controller.js';
import { ADMIN_AUDIT, type AdminAudit } from '../../shared-kernel/application/ports/admin-audit.js';
import { AccessTokenGuard, RolesGuard } from './interface/auth.guards.js';
import { MeController } from './interface/me.controller.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const TOTP_ISSUER = 'Gestocolecciones';
const RP_NAME = 'Gestocolecciones';

/** Las passkeys quedan ligadas al dominio de la web (APP_URL), que es quien las pide. */
function createWebAuthn(config: AppConfig): SimpleWebAuthn {
  const url = new URL(config.APP_URL);
  return new SimpleWebAuthn({ rpName: RP_NAME, rpId: url.hostname, origins: [url.origin] });
}
/** Solo se registran los proveedores con credenciales: sin ellas no hay botón ni rutas útiles. */
function createOAuthProviders(config: AppConfig): OAuthProvider[] {
  const providers: OAuthProvider[] = [];
  if (config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET) {
    providers.push(
      new GoogleOAuthProvider({
        clientId: config.GOOGLE_CLIENT_ID,
        clientSecret: config.GOOGLE_CLIENT_SECRET,
      }),
    );
  }
  return providers;
}

/** Contadores del segundo factor, separados de los de la contraseña. */
const MFA_THROTTLE = Symbol('MfaThrottle');

function createSecretCipher(config: AppConfig): AesGcmSecretCipher {
  if (config.MFA_ENCRYPTION_KEY) {
    return AesGcmSecretCipher.fromBase64(config.MFA_ENCRYPTION_KEY);
  }
  new Logger('Identity').warn(
    'Sin MFA_ENCRYPTION_KEY: las semillas TOTP se cifran con una clave fija de desarrollo',
  );
  return new AesGcmSecretCipher(createHash('sha256').update('gestocolecciones-dev-mfa').digest());
}

async function createAccessTokens(config: AppConfig): Promise<JoseAccessTokens> {
  let keys;
  if (config.JWT_PRIVATE_KEY && config.JWT_PUBLIC_KEY) {
    keys = await importAccessTokenKeys(config.JWT_PRIVATE_KEY, config.JWT_PUBLIC_KEY);
  } else {
    new Logger('Identity').warn(
      'Sin JWT_PRIVATE_KEY/JWT_PUBLIC_KEY: claves efímeras, las sesiones no sobreviven a un reinicio',
    );
    keys = await generateAccessTokenKeys();
  }
  return new JoseAccessTokens({
    keys,
    issuer: config.JWT_ISSUER,
    ttlSeconds: config.JWT_ACCESS_TTL_SECONDS,
  });
}

/** Composición del módulo identity: aquí (y solo aquí) se enchufan adaptadores a puertos. */
@Module({
  imports: [AdminAuditModule],
  controllers: [
    AuthController,
    MeController,
    AccessController,
    TwoFactorController,
    PasskeysController,
    OAuthController,
    OAuthIdentitiesController,
  ],
  providers: [
    // Adaptadores
    {
      provide: USER_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleUserRepository(db),
    },
    {
      provide: ACCOUNT_TOKEN_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleAccountTokenRepository(db),
    },
    {
      provide: REFRESH_SESSION_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleRefreshSessionRepository(db),
    },
    {
      provide: LOGIN_ATTEMPT_STORE,
      inject: [REDIS],
      useFactory: (redis: Redis) => new RedisLoginAttemptStore(redis),
    },
    {
      provide: TOTP_FACTOR_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleTotpFactorRepository(db),
    },
    {
      provide: RECOVERY_CODE_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleRecoveryCodeRepository(db),
    },
    { provide: TOTP, useFactory: () => new Rfc6238Totp(TOTP_ISSUER) },
    {
      provide: PASSKEY_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzlePasskeyRepository(db),
    },
    {
      provide: PASSKEY_CHALLENGE_STORE,
      inject: [REDIS],
      useFactory: (redis: Redis) => new RedisPasskeyChallengeStore(redis),
    },
    { provide: WEB_AUTHN, inject: [APP_CONFIG], useFactory: createWebAuthn },
    {
      provide: OAUTH_IDENTITY_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleOAuthIdentityRepository(db),
    },
    {
      provide: OAUTH_STATE_STORE,
      inject: [REDIS],
      useFactory: (redis: Redis) => new RedisOAuthStateStore(redis),
    },
    { provide: OAUTH_PROVIDERS, inject: [APP_CONFIG], useFactory: createOAuthProviders },
    {
      provide: OAUTH_APP_URL,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => config.APP_URL,
    },
    { provide: SECRET_CIPHER, inject: [APP_CONFIG], useFactory: createSecretCipher },
    { provide: RECOVERY_CODE_GENERATOR, useFactory: () => new CryptoRecoveryCodeGenerator() },
    { provide: PASSWORD_HASHER, useFactory: () => new Argon2PasswordHasher() },
    { provide: JoseAccessTokens, inject: [APP_CONFIG], useFactory: createAccessTokens },
    { provide: ACCESS_TOKEN_ISSUER, useExisting: JoseAccessTokens },
    { provide: ACCESS_TOKEN_VERIFIER, useExisting: JoseAccessTokens },
    {
      provide: COOKIE_SETTINGS,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({ secure: config.COOKIE_SECURE }),
    },
    { provide: OPAQUE_TOKEN_GENERATOR, useFactory: () => new CryptoOpaqueTokenGenerator() },
    {
      provide: BREACHED_PASSWORD_CHECKER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): BreachedPasswordChecker =>
        config.HIBP_ENABLED
          ? new HibpBreachedPasswordChecker()
          : new DisabledBreachedPasswordChecker(),
    },
    {
      provide: ACCOUNT_MAILER,
      inject: [EMAIL_SENDER, APP_CONFIG],
      useFactory: (sender: EmailSender, config: AppConfig) =>
        new TemplatedAccountMailer(sender, config.APP_URL),
    },
    // Servicios de aplicación
    {
      provide: NewPasswordValidator,
      inject: [BREACHED_PASSWORD_CHECKER],
      useFactory: (checker: BreachedPasswordChecker) => new NewPasswordValidator(checker),
    },
    {
      provide: EmailVerificationIssuer,
      inject: [
        ACCOUNT_TOKEN_REPOSITORY,
        OPAQUE_TOKEN_GENERATOR,
        ACCOUNT_MAILER,
        ID_GENERATOR,
        CLOCK,
      ],
      useFactory: (
        tokens: AccountTokenRepository,
        generator: OpaqueTokenGenerator,
        mailer: AccountMailer,
        ids: IdGenerator,
        clock: Clock,
      ) => new EmailVerificationIssuer(tokens, generator, mailer, ids, clock),
    },
    {
      provide: SessionIssuer,
      inject: [
        REFRESH_SESSION_REPOSITORY,
        ACCESS_TOKEN_ISSUER,
        OPAQUE_TOKEN_GENERATOR,
        ID_GENERATOR,
        CLOCK,
        APP_CONFIG,
      ],
      useFactory: (
        sessions: RefreshSessionRepository,
        accessTokens: AccessTokenIssuer,
        generator: OpaqueTokenGenerator,
        ids: IdGenerator,
        clock: Clock,
        config: AppConfig,
      ) =>
        new SessionIssuer(
          sessions,
          accessTokens,
          generator,
          ids,
          clock,
          config.REFRESH_TOKEN_TTL_DAYS * DAY_MS,
        ),
    },
    {
      provide: LoginThrottle,
      inject: [LOGIN_ATTEMPT_STORE],
      useFactory: (store: LoginAttemptStore) => new LoginThrottle(store),
    },
    {
      provide: MFA_THROTTLE,
      inject: [LOGIN_ATTEMPT_STORE],
      useFactory: (store: LoginAttemptStore) => new LoginThrottle(store, 'mfa:'),
    },
    {
      provide: SecondFactorVerifier,
      inject: [
        TOTP_FACTOR_REPOSITORY,
        RECOVERY_CODE_REPOSITORY,
        TOTP,
        SECRET_CIPHER,
        OPAQUE_TOKEN_GENERATOR,
        CLOCK,
      ],
      useFactory: (
        factors: TotpFactorRepository,
        codes: RecoveryCodeRepository,
        totp: Totp,
        cipher: SecretCipher,
        generator: OpaqueTokenGenerator,
        clock: Clock,
      ) => new SecondFactorVerifier(factors, codes, totp, cipher, generator, clock),
    },
    {
      provide: PasswordConfirmation,
      inject: [PASSWORD_HASHER, LoginThrottle],
      useFactory: (hasher: PasswordHasher, throttle: LoginThrottle) =>
        new PasswordConfirmation(hasher, throttle),
    },
    {
      provide: TwoFactorGuard,
      inject: [SecondFactorVerifier, MFA_THROTTLE],
      useFactory: (verifier: SecondFactorVerifier, throttle: LoginThrottle) =>
        new TwoFactorGuard(verifier, throttle),
    },
    {
      provide: RecoveryCodeIssuer,
      inject: [RECOVERY_CODE_REPOSITORY, RECOVERY_CODE_GENERATOR, OPAQUE_TOKEN_GENERATOR, CLOCK],
      useFactory: (
        codes: RecoveryCodeRepository,
        codeGenerator: RecoveryCodeGenerator,
        generator: OpaqueTokenGenerator,
        clock: Clock,
      ) => new RecoveryCodeIssuer(codes, codeGenerator, generator, clock),
    },
    {
      provide: MfaChallengeIssuer,
      inject: [
        TOTP_FACTOR_REPOSITORY,
        ACCOUNT_TOKEN_REPOSITORY,
        OPAQUE_TOKEN_GENERATOR,
        ID_GENERATOR,
        CLOCK,
      ],
      useFactory: (
        factors: TotpFactorRepository,
        tokens: AccountTokenRepository,
        generator: OpaqueTokenGenerator,
        ids: IdGenerator,
        clock: Clock,
      ) => new MfaChallengeIssuer(factors, tokens, generator, ids, clock),
    },
    // Casos de uso
    {
      provide: RegisterUser,
      inject: [
        USER_REPOSITORY,
        NewPasswordValidator,
        PASSWORD_HASHER,
        EmailVerificationIssuer,
        ACCOUNT_MAILER,
        ID_GENERATOR,
        CLOCK,
      ],
      useFactory: (
        users: UserRepository,
        passwords: NewPasswordValidator,
        hasher: PasswordHasher,
        verification: EmailVerificationIssuer,
        mailer: AccountMailer,
        ids: IdGenerator,
        clock: Clock,
      ) => new RegisterUser(users, passwords, hasher, verification, mailer, ids, clock),
    },
    {
      provide: VerifyEmail,
      inject: [ACCOUNT_TOKEN_REPOSITORY, USER_REPOSITORY, OPAQUE_TOKEN_GENERATOR, CLOCK],
      useFactory: (
        tokens: AccountTokenRepository,
        users: UserRepository,
        generator: OpaqueTokenGenerator,
        clock: Clock,
      ) => new VerifyEmail(tokens, users, generator, clock),
    },
    {
      provide: ResendEmailVerification,
      inject: [USER_REPOSITORY, EmailVerificationIssuer],
      useFactory: (users: UserRepository, verification: EmailVerificationIssuer) =>
        new ResendEmailVerification(users, verification),
    },
    {
      provide: LogIn,
      inject: [USER_REPOSITORY, PASSWORD_HASHER, SessionIssuer, LoginThrottle, MfaChallengeIssuer],
      useFactory: (
        users: UserRepository,
        hasher: PasswordHasher,
        sessions: SessionIssuer,
        throttle: LoginThrottle,
        mfa: MfaChallengeIssuer,
      ) => new LogIn(users, hasher, sessions, throttle, mfa),
    },
    {
      provide: CompleteMfaLogin,
      inject: [
        ACCOUNT_TOKEN_REPOSITORY,
        USER_REPOSITORY,
        OPAQUE_TOKEN_GENERATOR,
        TwoFactorGuard,
        SessionIssuer,
        CLOCK,
      ],
      useFactory: (
        tokens: AccountTokenRepository,
        users: UserRepository,
        generator: OpaqueTokenGenerator,
        twoFactor: TwoFactorGuard,
        sessions: SessionIssuer,
        clock: Clock,
      ) => new CompleteMfaLogin(tokens, users, generator, twoFactor, sessions, clock),
    },
    {
      provide: StartPasskeyRegistration,
      inject: [
        USER_REPOSITORY,
        PasswordConfirmation,
        TOTP_FACTOR_REPOSITORY,
        TwoFactorGuard,
        PASSKEY_REPOSITORY,
        WEB_AUTHN,
        PASSKEY_CHALLENGE_STORE,
        OPAQUE_TOKEN_GENERATOR,
      ],
      useFactory: (
        users: UserRepository,
        password: PasswordConfirmation,
        factors: TotpFactorRepository,
        twoFactor: TwoFactorGuard,
        passkeys: PasskeyRepository,
        webAuthn: WebAuthn,
        challenges: PasskeyChallengeStore,
        generator: OpaqueTokenGenerator,
      ) =>
        new StartPasskeyRegistration(
          users,
          password,
          factors,
          twoFactor,
          passkeys,
          webAuthn,
          challenges,
          generator,
        ),
    },
    {
      provide: FinishPasskeyRegistration,
      inject: [
        USER_REPOSITORY,
        PASSKEY_REPOSITORY,
        WEB_AUTHN,
        PASSKEY_CHALLENGE_STORE,
        ACCOUNT_MAILER,
        ID_GENERATOR,
        CLOCK,
      ],
      useFactory: (
        users: UserRepository,
        passkeys: PasskeyRepository,
        webAuthn: WebAuthn,
        challenges: PasskeyChallengeStore,
        mailer: AccountMailer,
        ids: IdGenerator,
        clock: Clock,
      ) => new FinishPasskeyRegistration(users, passkeys, webAuthn, challenges, mailer, ids, clock),
    },
    {
      provide: ListPasskeys,
      inject: [PASSKEY_REPOSITORY],
      useFactory: (passkeys: PasskeyRepository) => new ListPasskeys(passkeys),
    },
    {
      provide: DeletePasskey,
      inject: [PASSKEY_REPOSITORY],
      useFactory: (passkeys: PasskeyRepository) => new DeletePasskey(passkeys),
    },
    {
      provide: StartPasskeyLogin,
      inject: [WEB_AUTHN, PASSKEY_CHALLENGE_STORE, OPAQUE_TOKEN_GENERATOR],
      useFactory: (
        webAuthn: WebAuthn,
        challenges: PasskeyChallengeStore,
        generator: OpaqueTokenGenerator,
      ) => new StartPasskeyLogin(webAuthn, challenges, generator),
    },
    {
      provide: FinishPasskeyLogin,
      inject: [
        USER_REPOSITORY,
        PASSKEY_REPOSITORY,
        WEB_AUTHN,
        PASSKEY_CHALLENGE_STORE,
        SessionIssuer,
        CLOCK,
      ],
      useFactory: (
        users: UserRepository,
        passkeys: PasskeyRepository,
        webAuthn: WebAuthn,
        challenges: PasskeyChallengeStore,
        sessions: SessionIssuer,
        clock: Clock,
      ) => new FinishPasskeyLogin(users, passkeys, webAuthn, challenges, sessions, clock),
    },
    {
      provide: GetTwoFactorStatus,
      inject: [TOTP_FACTOR_REPOSITORY, RECOVERY_CODE_REPOSITORY],
      useFactory: (factors: TotpFactorRepository, codes: RecoveryCodeRepository) =>
        new GetTwoFactorStatus(factors, codes),
    },
    {
      provide: StartTotpEnrollment,
      inject: [
        USER_REPOSITORY,
        PasswordConfirmation,
        TOTP_FACTOR_REPOSITORY,
        TOTP,
        SECRET_CIPHER,
        CLOCK,
      ],
      useFactory: (
        users: UserRepository,
        password: PasswordConfirmation,
        factors: TotpFactorRepository,
        totp: Totp,
        cipher: SecretCipher,
        clock: Clock,
      ) => new StartTotpEnrollment(users, password, factors, totp, cipher, clock),
    },
    {
      provide: ConfirmTotpEnrollment,
      inject: [
        USER_REPOSITORY,
        TOTP_FACTOR_REPOSITORY,
        TOTP,
        SECRET_CIPHER,
        RecoveryCodeIssuer,
        ACCOUNT_MAILER,
        CLOCK,
      ],
      useFactory: (
        users: UserRepository,
        factors: TotpFactorRepository,
        totp: Totp,
        cipher: SecretCipher,
        codes: RecoveryCodeIssuer,
        mailer: AccountMailer,
        clock: Clock,
      ) => new ConfirmTotpEnrollment(users, factors, totp, cipher, codes, mailer, clock),
    },
    {
      provide: DisableTotp,
      inject: [
        USER_REPOSITORY,
        TOTP_FACTOR_REPOSITORY,
        RECOVERY_CODE_REPOSITORY,
        TwoFactorGuard,
        ACCOUNT_MAILER,
      ],
      useFactory: (
        users: UserRepository,
        factors: TotpFactorRepository,
        codes: RecoveryCodeRepository,
        twoFactor: TwoFactorGuard,
        mailer: AccountMailer,
      ) => new DisableTotp(users, factors, codes, twoFactor, mailer),
    },
    {
      provide: RegenerateRecoveryCodes,
      inject: [USER_REPOSITORY, TOTP_FACTOR_REPOSITORY, TwoFactorGuard, RecoveryCodeIssuer],
      useFactory: (
        users: UserRepository,
        factors: TotpFactorRepository,
        twoFactor: TwoFactorGuard,
        codes: RecoveryCodeIssuer,
      ) => new RegenerateRecoveryCodes(users, factors, twoFactor, codes),
    },
    {
      provide: RefreshUserSession,
      inject: [
        REFRESH_SESSION_REPOSITORY,
        USER_REPOSITORY,
        OPAQUE_TOKEN_GENERATOR,
        SessionIssuer,
        CLOCK,
      ],
      useFactory: (
        sessions: RefreshSessionRepository,
        users: UserRepository,
        generator: OpaqueTokenGenerator,
        issuer: SessionIssuer,
        clock: Clock,
      ) => new RefreshUserSession(sessions, users, generator, issuer, clock),
    },
    {
      provide: LogOut,
      inject: [REFRESH_SESSION_REPOSITORY, OPAQUE_TOKEN_GENERATOR, CLOCK],
      useFactory: (
        sessions: RefreshSessionRepository,
        generator: OpaqueTokenGenerator,
        clock: Clock,
      ) => new LogOut(sessions, generator, clock),
    },
    {
      provide: CheckUserRole,
      inject: [USER_REPOSITORY],
      useFactory: (users: UserRepository) => new CheckUserRole(users),
    },
    {
      provide: ChangeUserRole,
      inject: [USER_REPOSITORY, REFRESH_SESSION_REPOSITORY, CLOCK, ADMIN_AUDIT],
      useFactory: (
        users: UserRepository,
        sessions: RefreshSessionRepository,
        clock: Clock,
        audit: AdminAudit,
      ) => new ChangeUserRole(users, sessions, clock, audit),
    },
    {
      provide: GrantRole,
      inject: [USER_REPOSITORY, TOTP_FACTOR_REPOSITORY, TwoFactorGuard, ChangeUserRole],
      useFactory: (
        users: UserRepository,
        factors: TotpFactorRepository,
        twoFactor: TwoFactorGuard,
        changeRole: ChangeUserRole,
      ) => new GrantRole(users, factors, twoFactor, changeRole),
    },
    {
      provide: GetAccessOverview,
      inject: [USER_REPOSITORY, ADMIN_ACTION_REPOSITORY],
      useFactory: (users: UserRepository, actions: AdminActionRepository) =>
        new GetAccessOverview(users, actions),
    },
    {
      provide: GetCurrentUser,
      inject: [USER_REPOSITORY],
      useFactory: (users: UserRepository) => new GetCurrentUser(users),
    },
    {
      provide: RequestPasswordReset,
      inject: [
        USER_REPOSITORY,
        ACCOUNT_TOKEN_REPOSITORY,
        OPAQUE_TOKEN_GENERATOR,
        ACCOUNT_MAILER,
        ID_GENERATOR,
        CLOCK,
      ],
      useFactory: (
        users: UserRepository,
        tokens: AccountTokenRepository,
        generator: OpaqueTokenGenerator,
        mailer: AccountMailer,
        ids: IdGenerator,
        clock: Clock,
      ) => new RequestPasswordReset(users, tokens, generator, mailer, ids, clock),
    },
    {
      provide: ResetPassword,
      inject: [
        ACCOUNT_TOKEN_REPOSITORY,
        USER_REPOSITORY,
        REFRESH_SESSION_REPOSITORY,
        NewPasswordValidator,
        PASSWORD_HASHER,
        OPAQUE_TOKEN_GENERATOR,
        ACCOUNT_MAILER,
        CLOCK,
      ],
      useFactory: (
        tokens: AccountTokenRepository,
        users: UserRepository,
        sessions: RefreshSessionRepository,
        passwords: NewPasswordValidator,
        hasher: PasswordHasher,
        generator: OpaqueTokenGenerator,
        mailer: AccountMailer,
        clock: Clock,
      ) => new ResetPassword(tokens, users, sessions, passwords, hasher, generator, mailer, clock),
    },
    {
      provide: OAuthProviders,
      inject: [OAUTH_PROVIDERS],
      useFactory: (providers: OAuthProvider[]) => new OAuthProviders(providers),
    },
    {
      provide: OAuthFlowStarter,
      inject: [OAuthProviders, OAUTH_STATE_STORE, OPAQUE_TOKEN_GENERATOR, OAUTH_APP_URL],
      useFactory: (
        providers: OAuthProviders,
        states: OAuthStateStore,
        generator: OpaqueTokenGenerator,
        appUrl: string,
      ) => new OAuthFlowStarter(providers, states, generator, appUrl),
    },
    {
      provide: ListOAuthProviders,
      inject: [OAuthProviders],
      useFactory: (providers: OAuthProviders) => new ListOAuthProviders(providers),
    },
    {
      provide: StartOAuthLogin,
      inject: [OAuthFlowStarter],
      useFactory: (starter: OAuthFlowStarter) => new StartOAuthLogin(starter),
    },
    {
      provide: StartOAuthLink,
      inject: [
        USER_REPOSITORY,
        PasswordConfirmation,
        TOTP_FACTOR_REPOSITORY,
        TwoFactorGuard,
        OAUTH_IDENTITY_REPOSITORY,
        OAuthFlowStarter,
      ],
      useFactory: (
        users: UserRepository,
        password: PasswordConfirmation,
        factors: TotpFactorRepository,
        twoFactor: TwoFactorGuard,
        identities: OAuthIdentityRepository,
        starter: OAuthFlowStarter,
      ) => new StartOAuthLink(users, password, factors, twoFactor, identities, starter),
    },
    {
      provide: HandleOAuthCallback,
      inject: [
        OAuthProviders,
        OAUTH_STATE_STORE,
        OAUTH_IDENTITY_REPOSITORY,
        USER_REPOSITORY,
        ACCOUNT_TOKEN_REPOSITORY,
        PASSWORD_HASHER,
        OPAQUE_TOKEN_GENERATOR,
        ACCOUNT_MAILER,
        ID_GENERATOR,
        CLOCK,
        OAUTH_APP_URL,
      ],
      useFactory: (
        providers: OAuthProviders,
        states: OAuthStateStore,
        identities: OAuthIdentityRepository,
        users: UserRepository,
        tokens: AccountTokenRepository,
        hasher: PasswordHasher,
        generator: OpaqueTokenGenerator,
        mailer: AccountMailer,
        ids: IdGenerator,
        clock: Clock,
        appUrl: string,
      ) =>
        new HandleOAuthCallback(
          providers,
          states,
          identities,
          users,
          tokens,
          hasher,
          generator,
          mailer,
          ids,
          clock,
          appUrl,
        ),
    },
    {
      provide: CompleteOAuthLogin,
      inject: [
        ACCOUNT_TOKEN_REPOSITORY,
        USER_REPOSITORY,
        OPAQUE_TOKEN_GENERATOR,
        MfaChallengeIssuer,
        SessionIssuer,
        CLOCK,
      ],
      useFactory: (
        tokens: AccountTokenRepository,
        users: UserRepository,
        generator: OpaqueTokenGenerator,
        mfa: MfaChallengeIssuer,
        sessions: SessionIssuer,
        clock: Clock,
      ) => new CompleteOAuthLogin(tokens, users, generator, mfa, sessions, clock),
    },
    {
      provide: ListOAuthIdentities,
      inject: [OAUTH_IDENTITY_REPOSITORY],
      useFactory: (identities: OAuthIdentityRepository) => new ListOAuthIdentities(identities),
    },
    {
      provide: UnlinkOAuthIdentity,
      inject: [OAUTH_IDENTITY_REPOSITORY],
      useFactory: (identities: OAuthIdentityRepository) => new UnlinkOAuthIdentity(identities),
    },
    {
      provide: FindAccountContact,
      inject: [USER_REPOSITORY],
      useFactory: (users: UserRepository) => new FindAccountContact(users),
    },
    // Guards globales: todo exige token salvo @Public(), y @Roles() restringe por rol.
    { provide: APP_GUARD, useClass: AccessTokenGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [FindAccountContact, CheckUserRole],
})
export class IdentityModule {}
