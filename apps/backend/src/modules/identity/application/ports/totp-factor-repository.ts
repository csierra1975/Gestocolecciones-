import type { TotpFactor } from '../../domain/totp-factor.js';

export interface TotpFactorRepository {
  findByUser(userId: string): Promise<TotpFactor | null>;
  /** Inserta o sustituye el factor del usuario. */
  save(factor: TotpFactor): Promise<void>;
  /**
   * Registra el uso de un código del paso `step` si es posterior al último usado. Atómico:
   * con dos peticiones a la vez con el mismo código, solo una recibe `true`.
   */
  recordUse(userId: string, step: number): Promise<boolean>;
  delete(userId: string): Promise<void>;
}

export const TOTP_FACTOR_REPOSITORY = Symbol('TotpFactorRepository');
