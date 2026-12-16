/** Códigos de recuperación de un usuario. Solo se guardan hashes. */
export interface RecoveryCodeRepository {
  /** Borra los anteriores y guarda estos. */
  replaceAll(userId: string, codeHashes: readonly string[], now: Date): Promise<void>;
  /** Marca como usado el código si existe y estaba sin usar. Atómico: dos usos a la vez, uno gana. */
  consume(userId: string, codeHash: string, now: Date): Promise<boolean>;
  countUnused(userId: string): Promise<number>;
  deleteAll(userId: string): Promise<void>;
}

export const RECOVERY_CODE_REPOSITORY = Symbol('RecoveryCodeRepository');
