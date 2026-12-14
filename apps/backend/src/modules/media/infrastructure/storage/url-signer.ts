import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Firma HMAC-SHA256 de las URLs del almacenamiento local: la clave del fichero y la hora de
 * caducidad. Sin la clave secreta no se puede fabricar ni alargar una URL.
 */
export class UrlSigner {
  constructor(private readonly secret: string) {}

  sign(key: string, expiresAtSeconds: number): string {
    return createHmac('sha256', this.secret)
      .update(`${key}:${String(expiresAtSeconds)}`)
      .digest('base64url');
  }

  verify(key: string, expiresAtSeconds: number, signature: string, nowSeconds: number): boolean {
    if (!Number.isInteger(expiresAtSeconds) || expiresAtSeconds < nowSeconds) return false;
    const expected = Buffer.from(this.sign(key, expiresAtSeconds));
    const given = Buffer.from(signature);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }
}
