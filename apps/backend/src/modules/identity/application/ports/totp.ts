/** Algoritmo TOTP (RFC 6238): pasos de 30 s, 6 dígitos, HMAC-SHA1. */
export interface Totp {
  /** Secreto aleatorio nuevo en Base32, tal como lo teclea o escanea la app de autenticación. */
  generateSecret(): string;
  /** URI `otpauth://` que codifica el QR. */
  provisioningUri(secret: string, accountName: string): string;
  /**
   * Paso de tiempo cuyo código coincide con `code`, tolerando un paso de desfase hacia
   * cada lado; `null` si no coincide ninguno.
   */
  matchingStep(secret: string, code: string, now: Date): number | null;
}

export const TOTP = Symbol('Totp');
