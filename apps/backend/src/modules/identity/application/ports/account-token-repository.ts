import type { AccountToken, AccountTokenPurpose } from '../../domain/account-token.js';

/** Persistencia de tokens de un solo uso (verificación de email y reset de contraseña). */
export interface AccountTokenRepository {
  save(token: AccountToken): Promise<void>;
  findByHash(purpose: AccountTokenPurpose, tokenHash: string): Promise<AccountToken | null>;
  /** Marca como usados todos los tokens pendientes de ese usuario y propósito. */
  invalidateAll(userId: string, purpose: AccountTokenPurpose, now: Date): Promise<void>;
}

export const ACCOUNT_TOKEN_REPOSITORY = Symbol('AccountTokenRepository');
