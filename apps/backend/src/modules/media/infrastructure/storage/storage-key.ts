import { randomBytes } from 'node:crypto';

/** Nombre aleatorio de 128 bits, sin nada del cliente: `3f9c…e1.webp`. */
export const newStorageKey = (): string => `${randomBytes(16).toString('hex')}.webp`;

/** Las claves válidas tienen exactamente esa forma (también evita rutas como `../`). */
export function isStorageKey(key: string): boolean {
  if (key.length !== 37 || !key.endsWith('.webp')) return false;
  for (let i = 0; i < 32; i++) {
    const c = key.charAt(i);
    if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return false;
  }
  return true;
}
