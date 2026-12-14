import { createHash, randomBytes } from 'node:crypto';
import type {
  OpaqueToken,
  OpaqueTokenGenerator,
} from '../application/ports/opaque-token-generator.js';

/**
 * 256 bits aleatorios en base64url. Basta SHA-256 para guardarlos: a diferencia de una
 * contraseña, el token tiene entropía completa y no admite ataques de diccionario.
 */
export class CryptoOpaqueTokenGenerator implements OpaqueTokenGenerator {
  generate(): OpaqueToken {
    const token = randomBytes(32).toString('base64url');
    return { token, hash: this.hash(token) };
  }

  hash(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }
}
