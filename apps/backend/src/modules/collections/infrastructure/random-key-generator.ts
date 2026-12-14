import { randomInt } from 'node:crypto';
import type { KeyGenerator } from '../domain/custom-field.js';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** Claves de campos y opciones: prefijo y 8 caracteres aleatorios (`cf_x8k2m0qz`). */
export const randomKeyGenerator: KeyGenerator = (prefix) => {
  let suffix = '';
  for (let i = 0; i < 8; i++) suffix += ALPHABET.charAt(randomInt(ALPHABET.length));
  return `${prefix}_${suffix}`;
};
