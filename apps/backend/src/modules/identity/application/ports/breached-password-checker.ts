/**
 * Puerto que comprueba si una contraseña aparece en filtraciones conocidas
 * (Have I Been Pwned por k-anonimato en producción).
 */
export interface BreachedPasswordChecker {
  isBreached(plain: string): Promise<boolean>;
}

export const BREACHED_PASSWORD_CHECKER = Symbol('BreachedPasswordChecker');
