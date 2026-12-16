import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { EmailVerificationIssuer } from '../application/email-verification-issuer.js';
import { NewPasswordValidator } from '../application/new-password-validator.js';
import { LoginThrottle } from '../application/login-throttle.js';
import { SessionIssuer } from '../application/session-issuer.js';
import { MfaChallengeIssuer } from '../application/mfa-challenge-issuer.js';
import { RecoveryCodeIssuer } from '../application/recovery-code-issuer.js';
import { SecondFactorVerifier } from '../application/second-factor-verifier.js';
import { TwoFactorGuard } from '../application/two-factor-guard.js';
import { FakeRecoveryCodeGenerator } from './fake-recovery-code-generator.js';
import { FakeSecretCipher } from './fake-secret-cipher.js';
import { FakeTotp } from './fake-totp.js';
import { InMemoryRecoveryCodeRepository } from './in-memory-recovery-code-repository.js';
import { InMemoryTotpFactorRepository } from './in-memory-totp-factor-repository.js';
import { InMemoryLoginAttemptStore } from './in-memory-login-attempt-store.js';
import { FakeAccessTokens } from './fake-access-tokens.js';
import { InMemoryRefreshSessionRepository } from './in-memory-refresh-session-repository.js';
import { FakeAccountMailer } from './fake-account-mailer.js';
import { FakeBreachedPasswordChecker } from './fake-breached-password-checker.js';
import { FakeOpaqueTokenGenerator } from './fake-opaque-token-generator.js';
import { FakePasswordHasher } from './fake-password-hasher.js';
import { InMemoryAccountTokenRepository } from './in-memory-account-token-repository.js';
import { InMemoryUserRepository } from './in-memory-user-repository.js';

export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** Todos los fakes del módulo identity conectados entre sí, para tests de casos de uso. */
export function identityFixture() {
  const clock = new FixedClock(new Date('2026-05-01T10:00:00.000Z'));
  const ids = new SequentialIdGenerator('id');
  const users = new InMemoryUserRepository();
  const tokens = new InMemoryAccountTokenRepository();
  const generator = new FakeOpaqueTokenGenerator();
  const mailer = new FakeAccountMailer();
  const hasher = new FakePasswordHasher();
  const breached = new FakeBreachedPasswordChecker();
  const passwords = new NewPasswordValidator(breached);
  const verification = new EmailVerificationIssuer(tokens, generator, mailer, ids, clock);
  const sessions = new InMemoryRefreshSessionRepository();
  const accessTokens = new FakeAccessTokens();
  const sessionIssuer = new SessionIssuer(
    sessions,
    accessTokens,
    generator,
    ids,
    clock,
    REFRESH_TTL_MS,
  );
  const loginAttempts = new InMemoryLoginAttemptStore(clock);
  const loginThrottle = new LoginThrottle(loginAttempts);
  const totpFactors = new InMemoryTotpFactorRepository();
  const recoveryCodes = new InMemoryRecoveryCodeRepository();
  const totp = new FakeTotp();
  const cipher = new FakeSecretCipher();
  const recoveryCodeIssuer = new RecoveryCodeIssuer(
    recoveryCodes,
    new FakeRecoveryCodeGenerator(),
    generator,
    clock,
  );
  const mfaChallenges = new MfaChallengeIssuer(totpFactors, tokens, generator, ids, clock);
  const secondFactor = new SecondFactorVerifier(
    totpFactors,
    recoveryCodes,
    totp,
    cipher,
    generator,
    clock,
  );
  const mfaThrottle = new LoginThrottle(loginAttempts, 'mfa:');
  const twoFactorGuard = new TwoFactorGuard(secondFactor, mfaThrottle);
  return {
    clock,
    ids,
    users,
    tokens,
    generator,
    mailer,
    hasher,
    breached,
    passwords,
    verification,
    sessions,
    accessTokens,
    sessionIssuer,
    loginAttempts,
    loginThrottle,
    totpFactors,
    recoveryCodes,
    totp,
    cipher,
    recoveryCodeIssuer,
    mfaChallenges,
    secondFactor,
    mfaThrottle,
    twoFactorGuard,
  };
}

export type IdentityFixture = ReturnType<typeof identityFixture>;
