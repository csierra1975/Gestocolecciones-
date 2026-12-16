/** Códigos de recuperación que se entregan al activar la verificación en dos pasos. */
export const RECOVERY_CODE_COUNT = 10;

/** Alfabeto sin caracteres confundibles (0/O, 1/I): 32 símbolos, 5 bits cada uno. */
export const RECOVERY_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** 12 símbolos (60 bits), mostrados en grupos de cuatro: `ABCD-EFGH-JKMN`. */
export const RECOVERY_CODE_LENGTH = 12;

/** Normaliza lo que escribe el usuario: mayúsculas, sin espacios ni guiones. */
export function normalizeRecoveryCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, '');
}

export function formatRecoveryCode(raw: string): string {
  return raw.match(/.{1,4}/g)?.join('-') ?? raw;
}

/** Un código TOTP son 6 dígitos; cualquier otra cosa se trata como código de recuperación. */
export function isTotpCode(input: string): boolean {
  return /^\d{6}$/.test(input.replace(/\s/g, ''));
}
