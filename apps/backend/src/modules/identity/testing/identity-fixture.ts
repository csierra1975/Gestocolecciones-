import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { EmailVerificationIssuer } from '../application/email-verification-issuer.js';
import { NewPasswordValidator } from '../application/new-password-validator.js';
import { FakeAccountMailer } from './fake-account-mailer.js';
import { FakeBreachedPasswordChecker } from './fake-breached-password-checker.js';
import { FakeOpaqueTokenGenerator } from './fake-opaque-token-generator.js';
import { FakePasswordHasher } from './fake-password-hasher.js';
import { InMemoryAccountTokenRepository } from './in-memory-account-token-repository.js';
import { InMemoryUserRepository } from './in-memory-user-repository.js';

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
  };
}

export type IdentityFixture = ReturnType<typeof identityFixture>;
