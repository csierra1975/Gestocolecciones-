/** Genera códigos de recuperación aleatorios, sin formato (`RECOVERY_CODE_LENGTH` símbolos). */
export interface RecoveryCodeGenerator {
  generate(count: number): string[];
}

export const RECOVERY_CODE_GENERATOR = Symbol('RecoveryCodeGenerator');
