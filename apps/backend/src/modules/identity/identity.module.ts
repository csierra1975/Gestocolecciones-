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
import { AccessTokenGuard, RolesGuard } from './interface/auth.guards.js';
import { MeController } from './interface/me.controller.js';

const DAY_MS = 24 * 60 * 60 * 1000;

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
  controllers: [AuthController, MeController],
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
      inject: [USER_REPOSITORY, PASSWORD_HASHER, SessionIssuer, LoginThrottle],
      useFactory: (
        users: UserRepository,
        hasher: PasswordHasher,
        sessions: SessionIssuer,
        throttle: LoginThrottle,
      ) => new LogIn(users, hasher, sessions, throttle),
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
      provide: FindAccountContact,
      inject: [USER_REPOSITORY],
      useFactory: (users: UserRepository) => new FindAccountContact(users),
    },
    // Guards globales: todo exige token salvo @Public(), y @Roles() restringe por rol.
    { provide: APP_GUARD, useClass: AccessTokenGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [FindAccountContact],
})
export class IdentityModule {}
