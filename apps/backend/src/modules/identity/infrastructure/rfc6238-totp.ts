import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Totp } from '../application/ports/totp.js';

const STEP_SECONDS = 30;
const DIGITS = 6;
/** Pasos de desfase admitidos a cada lado (relojes de móvil algo adelantados o atrasados). */
const DRIFT_STEPS = 1;
/** 160 bits, el tamaño de la salida de HMAC-SHA1 que recomienda la RFC 4226. */
const SECRET_BYTES = 20;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/**
 * TOTP de la RFC 6238 con los parámetros que entienden todas las apps de autenticación
 * (SHA-1, 6 dígitos, 30 s). Implementado sobre `node:crypto` para no depender de terceros
 * en algo tan pequeño y sensible; lo cubren los vectores de prueba de la RFC.
 */
export class Rfc6238Totp implements Totp {
  constructor(private readonly issuer: string) {}

  generateSecret(): string {
    return encodeBase32(randomBytes(SECRET_BYTES));
  }

  provisioningUri(secret: string, accountName: string): string {
    const label = `${encodeURIComponent(this.issuer)}:${encodeURIComponent(accountName)}`;
    const params = new URLSearchParams({
      secret,
      issuer: this.issuer,
      algorithm: 'SHA1',
      digits: String(DIGITS),
      period: String(STEP_SECONDS),
    });
    return `otpauth://totp/${label}?${params.toString()}`;
  }

  matchingStep(secret: string, code: string, now: Date): number | null {
    if (!/^\d{6}$/.test(code)) {
      return null;
    }
    const key = decodeBase32(secret);
    const current = Math.floor(now.getTime() / 1000 / STEP_SECONDS);
    const given = Buffer.from(code);
    let match: number | null = null;
    // Se recorren todos los pasos aunque uno coincida, para no filtrar cuál por el tiempo.
    for (let step = current - DRIFT_STEPS; step <= current + DRIFT_STEPS; step++) {
      if (timingSafeEqual(Buffer.from(hotp(key, step, DIGITS)), given) && match === null) {
        match = step;
      }
    }
    return match;
  }
}

/** HOTP de la RFC 4226 para el contador `counter`. */
export function hotp(key: Buffer, counter: number, digits: number, algorithm = 'sha1'): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac(algorithm, key).update(message).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** digits).padStart(digits, '0');
}

export function encodeBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32.charAt((value >>> (bits - 5)) & 31);
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32.charAt((value << (5 - bits)) & 31);
  }
  return output;
}

export function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index < 0) {
      throw new Error('Secreto Base32 no válido');
    }
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}
