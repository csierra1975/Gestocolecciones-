/**
 * Puerto para saber si dos personas se han bloqueado (en cualquier sentido). Lo implementa
 * `moderation` y lo usan los módulos de los que `moderation` depende (social, profiles), que no
 * pueden importarlo sin crear un ciclo, y los que generan avisos (ADR 057).
 */
export interface BlockChecker {
  areBlocked(firstId: string, secondId: string): Promise<boolean>;
}

export const BLOCK_CHECKER = Symbol('BlockChecker');
