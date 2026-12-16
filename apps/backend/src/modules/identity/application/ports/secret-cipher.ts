/** Cifrado simétrico autenticado de secretos que hay que poder recuperar (semillas TOTP). */
export interface SecretCipher {
  encrypt(plaintext: string): string;
  /** Lanza si el texto cifrado está manipulado o se cifró con otra clave. */
  decrypt(ciphertext: string): string;
}

export const SECRET_CIPHER = Symbol('SecretCipher');
