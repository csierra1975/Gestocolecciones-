/**
 * Bloqueo progresivo de login: a partir de `threshold` fallos seguidos, cada fallo bloquea
 * durante `baseMs`, el doble que el anterior, hasta `maxMs`. Es temporal a propósito: un
 * bloqueo permanente por cuenta permitiría a cualquiera dejar sin acceso a otro usuario.
 */
export interface LockoutPolicy {
  readonly threshold: number;
  readonly baseMs: number;
  readonly maxMs: number;
}

const MINUTE = 60_000;

/** Por cuenta desde una misma IP: 5 fallos, después 1, 2, 4, 8 y como máximo 15 minutos. */
export const ACCOUNT_LOCKOUT: LockoutPolicy = { threshold: 5, baseMs: MINUTE, maxMs: 15 * MINUTE };

/**
 * Por cuenta sumando todas las IP (fuerza bruta distribuida): más margen, y no se aplica a
 * las IP desde las que la cuenta ya entró bien. Así nadie puede dejar a otra persona sin
 * acceso solo con saber su email.
 */
export const ACCOUNT_DISTRIBUTED_LOCKOUT: LockoutPolicy = {
  threshold: 20,
  baseMs: MINUTE,
  maxMs: 15 * MINUTE,
};

/** Por IP: más margen (NAT, oficinas) y hasta una hora. */
export const IP_LOCKOUT: LockoutPolicy = { threshold: 20, baseMs: MINUTE, maxMs: 60 * MINUTE };

export function lockoutDurationMs(failures: number, policy: LockoutPolicy): number {
  if (failures < policy.threshold) {
    return 0;
  }
  const doublings = Math.min(failures - policy.threshold, 30);
  return Math.min(policy.baseMs * 2 ** doublings, policy.maxMs);
}
