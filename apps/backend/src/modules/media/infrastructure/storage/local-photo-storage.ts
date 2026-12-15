import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Clock } from '../../../../shared-kernel/application/ports/clock.js';
import type { PhotoStorage } from '../../application/ports/photo-storage.js';
import { isStorageKey } from './storage-key.js';
import type { UrlSigner } from './url-signer.js';

/** Ruta pública (relativa a la web, que comparte dominio con la API) de las fotos locales. */
export const LOCAL_MEDIA_PATH = '/api/v1/media';

/**
 * Fotos en disco (servidor propio o un volumen montado en Docker). La API las sirve en
 * `GET /media/:key` solo con una firma válida y sin caducar.
 */
export class LocalPhotoStorage implements PhotoStorage {
  private readonly root: string;

  constructor(
    directory: string,
    private readonly signer: UrlSigner,
    private readonly clock: Clock,
  ) {
    this.root = resolve(directory);
  }

  async put(key: string, bytes: Uint8Array): Promise<void> {
    await mkdir(this.root, { recursive: true });
    await writeFile(this.pathOf(key), bytes, { mode: 0o600 });
  }

  async delete(key: string): Promise<void> {
    await rm(this.pathOf(key), { force: true });
  }

  signedUrl(key: string, ttlSeconds: number): Promise<string> {
    const expires = Math.floor(this.clock.now().getTime() / 1000) + ttlSeconds;
    const signature = this.signer.sign(key, expires);
    return Promise.resolve(
      `${LOCAL_MEDIA_PATH}/${key}?expires=${String(expires)}&signature=${signature}`,
    );
  }

  /** Contenido de una foto si la firma es válida; null en cualquier otro caso. */
  async read(key: string, expires: number, signature: string): Promise<Uint8Array | null> {
    const now = Math.floor(this.clock.now().getTime() / 1000);
    if (!isStorageKey(key) || !this.signer.verify(key, expires, signature, now)) return null;
    try {
      return await readFile(this.pathOf(key));
    } catch {
      return null;
    }
  }

  private pathOf(key: string): string {
    if (!isStorageKey(key)) throw new Error('Clave de almacenamiento no válida');
    return join(this.root, key);
  }
}
