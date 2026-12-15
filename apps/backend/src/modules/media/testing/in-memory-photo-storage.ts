import type { PhotoStorage } from '../application/ports/photo-storage.js';

/** Almacenamiento en memoria; las URLs firmadas son de mentira pero deterministas. */
export class InMemoryPhotoStorage implements PhotoStorage {
  readonly files = new Map<string, { bytes: Uint8Array; contentType: string }>();
  /** Claves cuyo borrado falla, para probar los reintentos. */
  readonly failingDeletes = new Set<string>();

  put(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
    this.files.set(key, { bytes, contentType });
    return Promise.resolve();
  }

  delete(key: string): Promise<void> {
    if (this.failingDeletes.has(key)) return Promise.reject(new Error('storage unavailable'));
    this.files.delete(key);
    return Promise.resolve();
  }

  signedUrl(key: string, ttlSeconds: number): Promise<string> {
    return Promise.resolve(`https://storage.test/${key}?ttl=${String(ttlSeconds)}`);
  }
}
