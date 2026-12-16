import type { SecretCipher } from '../application/ports/secret-cipher.js';

/** «Cifra» envolviendo el texto, para comprobar que nunca se guarda en claro. */
export class FakeSecretCipher implements SecretCipher {
  encrypt(plaintext: string): string {
    return `enc(${plaintext})`;
  }

  decrypt(ciphertext: string): string {
    const match = /^enc\((.*)\)$/.exec(ciphertext);
    if (!match?.[1]) {
      throw new Error('ciphertext no válido');
    }
    return match[1];
  }
}
