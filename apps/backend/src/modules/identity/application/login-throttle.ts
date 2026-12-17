import {
  ACCOUNT_DISTRIBUTED_LOCKOUT,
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

/** Una IP desde la que la cuenta entró bien se recuerda 30 días. */
const TRUSTED_IP_MS = 30 * 24 * 60 * 60 * 1000;

interface ThrottleKey {
  readonly key: string;
  readonly policy: LockoutPolicy;
  /** Las IP de confianza de la cuenta no respetan este bloqueo. */
  readonly skippedWhenTrusted: boolean;
}

/**
 * Bloqueo progresivo de login con tres contadores (ADR 066):
 *
 * - cuenta + IP: frena a quien prueba contraseñas desde una IP (5 fallos);
 * - cuenta en total: frena la fuerza bruta repartida entre muchas IP (20 fallos), pero no
 *   bloquea las IP desde las que la cuenta ya entró bien, para que nadie pueda dejar a otra
 *   persona sin acceso solo con saber su email;
 * - IP: frena a quien prueba muchas cuentas (20 fallos).
 *
 * La clave de cuenta es el email tal como llega (normalizado), exista o no: así el bloqueo no
 * revela qué emails tienen cuenta.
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
    const trusted = attempt.ip !== null && (await this.store.isTrusted(this.trustKey(attempt)));
    const keys = this.keys(attempt).filter((k) => !(trusted && k.skippedWhenTrusted));
    const waits = await Promise.all(keys.map(({ key }) => this.store.lockedForMs(key)));
    return Math.max(0, ...waits);
  }

  async recordFailure(attempt: LoginAttempt): Promise<void> {
    for (const { key, policy } of this.keys(attempt)) {
      const failures = await this.store.registerFailure(key, FAILURE_WINDOW_MS);
      const duration = lockoutDurationMs(failures, policy);
      if (duration > 0) {
        await this.store.lock(key, duration);
      }
    }
  }

  /**
   * Un acierto limpia los contadores de la cuenta, no el de la IP (si no, bastaría una cuenta
   * propia para seguir probando otras), y deja la IP como de confianza para esa cuenta.
   */
  async recordSuccess(attempt: LoginAttempt): Promise<void> {
    for (const { key, policy } of this.keys(attempt)) {
      if (policy !== IP_LOCKOUT) {
        await this.store.clear(key);
      }
    }
    if (attempt.ip !== null) {
      await this.store.trust(this.trustKey(attempt), TRUSTED_IP_MS);
    }
  }

  private keys(attempt: LoginAttempt): ThrottleKey[] {
    const account = accountOf(attempt.email);
    if (!attempt.ip) {
      // Sin IP no se puede separar por origen: el contador estricto va sobre la cuenta.
      return [
        {
          key: `${this.scope}account:${account}`,
          policy: ACCOUNT_LOCKOUT,
          skippedWhenTrusted: false,
        },
      ];
    }
    return [
      {
        key: `${this.scope}account-ip:${account}|${attempt.ip}`,
        policy: ACCOUNT_LOCKOUT,
        skippedWhenTrusted: false,
      },
      {
        key: `${this.scope}account:${account}`,
        policy: ACCOUNT_DISTRIBUTED_LOCKOUT,
        skippedWhenTrusted: true,
      },
      { key: `${this.scope}ip:${attempt.ip}`, policy: IP_LOCKOUT, skippedWhenTrusted: false },
    ];
  }

  private trustKey(attempt: LoginAttempt): string {
    return `${this.scope}trusted:${accountOf(attempt.email)}|${attempt.ip ?? ''}`;
  }
}

const accountOf = (email: string) => email.trim().toLowerCase();
