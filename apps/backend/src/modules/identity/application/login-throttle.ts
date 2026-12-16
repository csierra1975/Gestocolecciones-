import {
  ACCOUNT_LOCKOUT,
  IP_LOCKOUT,
  lockoutDurationMs,
  type LockoutPolicy,
} from '../domain/login-lockout.js';
import type { LoginAttemptStore } from './ports/login-attempt-store.js';

export interface LoginAttempt {
  readonly email: string;
  readonly ip: string | null;
}

/** Los fallos se olvidan tras 24 horas sin fallar. */
const FAILURE_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Bloqueo progresivo por cuenta y por IP. La clave de cuenta es el email tal como llega
 * (normalizado), exista o no: así el bloqueo no revela qué emails tienen cuenta.
 */
export class LoginThrottle {
  /**
   * `scope` separa contadores: el segundo factor lleva los suyos para que acertar la
   * contraseña (que limpia la cuenta) no reinicie los intentos de adivinar el código.
   */
  constructor(
    private readonly store: LoginAttemptStore,
    private readonly scope = '',
  ) {}

  async retryAfterMs(attempt: LoginAttempt): Promise<number> {
    const waits = await Promise.all(this.keys(attempt).map(([key]) => this.store.lockedForMs(key)));
    return Math.max(0, ...waits);
  }

  async recordFailure(attempt: LoginAttempt): Promise<void> {
    for (const [key, policy] of this.keys(attempt)) {
      const failures = await this.store.registerFailure(key, FAILURE_WINDOW_MS);
      const duration = lockoutDurationMs(failures, policy);
      if (duration > 0) {
        await this.store.lock(key, duration);
      }
    }
  }

  /** Un acierto limpia la cuenta, no la IP: si no, bastaría una cuenta propia para seguir. */
  async recordSuccess(attempt: LoginAttempt): Promise<void> {
    await this.store.clear(this.scope + accountKey(attempt.email));
  }

  private keys(attempt: LoginAttempt): [string, LockoutPolicy][] {
    const keys: [string, LockoutPolicy][] = [
      [this.scope + accountKey(attempt.email), ACCOUNT_LOCKOUT],
    ];
    if (attempt.ip) {
      keys.push([`${this.scope}ip:${attempt.ip}`, IP_LOCKOUT]);
    }
    return keys;
  }
}

const accountKey = (email: string) => `account:${email.trim().toLowerCase()}`;
