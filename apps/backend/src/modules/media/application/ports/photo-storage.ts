/**
 * Almacenamiento privado de las fotos. Los adaptadores (disco local, S3 o compatible) se
 * eligen por configuración (ADR 027); ninguno expone los ficheros públicamente: la única
 * forma de verlos es una URL firmada que caduca.
 */
export interface PhotoStorage {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** Borrar una clave que no existe no es un error. */
  delete(key: string): Promise<void>;
  /** URL firmada para leer la foto durante `ttlSeconds`. */
  signedUrl(key: string, ttlSeconds: number): Promise<string>;
}

export const PHOTO_STORAGE = Symbol('PhotoStorage');
