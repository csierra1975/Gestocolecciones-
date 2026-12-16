import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { SecretCipher } from '../application/ports/secret-cipher.js';

const VERSION = 'v1';
const IV_BYTES = 12;
const KEY_BYTES = 32;
/** Etiqueta completa de 128 bits: no se aceptan etiquetas truncadas. */
const TAG_BYTES = 16;

/**
 * AES-256-GCM con IV aleatorio por mensaje. Formato `v1.<iv>.<tag>.<datos>` en base64url;
 * la versión deja sitio para rotar la clave o el algoritmo sin migrar a ciegas.
 */
export class AesGcmSecretCipher implements SecretCipher {
  private readonly key: Buffer;

  constructor(key: Buffer) {
    if (key.length !== KEY_BYTES) {
      throw new Error('La clave de cifrado de secretos debe tener 32 bytes');
    }
    this.key = key;
  }

  /** Clave en base64 (32 bytes), como la guarda `MFA_ENCRYPTION_KEY`. */
  static fromBase64(value: string): AesGcmSecretCipher {
    return new AesGcmSecretCipher(Buffer.from(value, 'base64'));
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv, { authTagLength: TAG_BYTES });
    const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [VERSION, iv, tag, data]
      .map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
      .join('.');
  }

  decrypt(ciphertext: string): string {
    const [version, iv, tag, data] = ciphertext.split('.');
    if (version !== VERSION || !iv || !tag || data === undefined) {
      throw new Error('Secreto cifrado con un formato desconocido');
    }
    const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(iv, 'base64url'), {
      authTagLength: TAG_BYTES,
    });
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }
}
