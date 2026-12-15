import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FixedClock } from '../../../../shared-kernel/testing/fixed-clock.js';
import { LocalPhotoStorage } from './local-photo-storage.js';
import { isStorageKey, newStorageKey } from './storage-key.js';
import { UrlSigner } from './url-signer.js';

const BYTES = Uint8Array.from([1, 2, 3]);

describe('LocalPhotoStorage', () => {
  let dir: string;
  let clock: FixedClock;
  let storage: LocalPhotoStorage;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'media-'));
    clock = new FixedClock();
    storage = new LocalPhotoStorage(dir, new UrlSigner('s'.repeat(32)), clock);
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const parse = (url: string) => {
    const parsed = new URL(url, 'http://app.test');
    return {
      path: parsed.pathname,
      key: parsed.pathname.split('/').at(-1) ?? '',
      expires: Number(parsed.searchParams.get('expires')),
      signature: parsed.searchParams.get('signature') ?? '',
    };
  };

  it('guarda con permisos privados y lee con una URL firmada hasta que caduca', async () => {
    const key = newStorageKey();
    await storage.put(key, BYTES);
    expect((await stat(join(dir, key))).mode & 0o777).toBe(0o600);

    const url = parse(await storage.signedUrl(key, 300));
    expect(url.path).toBe(`/api/v1/media/${key}`);
    expect(await storage.read(url.key, url.expires, url.signature)).toEqual(Buffer.from(BYTES));

    clock.advance(301_000);
    expect(await storage.read(url.key, url.expires, url.signature)).toBeNull();
  });

  it('no lee con firmas manipuladas, otra clave ni rutas fuera del directorio', async () => {
    const key = newStorageKey();
    const other = newStorageKey();
    await storage.put(key, BYTES);
    await storage.put(other, BYTES);
    const url = parse(await storage.signedUrl(key, 300));

    expect(await storage.read(key, url.expires + 3600, url.signature)).toBeNull();
    expect(await storage.read(other, url.expires, url.signature)).toBeNull();
    expect(await storage.read(key, url.expires, `${url.signature}x`)).toBeNull();
    expect(await storage.read('../../etc/passwd', url.expires, url.signature)).toBeNull();
    await expect(storage.put('../escape.webp', BYTES)).rejects.toThrow();
  });

  it('borrar es idempotente', async () => {
    const key = newStorageKey();
    await storage.put(key, BYTES);
    await storage.delete(key);
    await storage.delete(key);
    expect(await readdir(dir)).toEqual([]);
  });

  it('las claves son aleatorias y con forma fija', () => {
    const keys = new Set(Array.from({ length: 50 }, newStorageKey));
    expect(keys.size).toBe(50);
    expect([...keys].every(isStorageKey)).toBe(true);
    expect(isStorageKey('ABCDEF0123456789abcdef0123456789.webp')).toBe(false);
    expect(isStorageKey('0123456789abcdef0123456789abcdef.png')).toBe(false);
  });
});
