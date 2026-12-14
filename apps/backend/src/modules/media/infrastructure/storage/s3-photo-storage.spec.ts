import { S3PhotoStorage } from './s3-photo-storage.js';

describe('S3PhotoStorage', () => {
  it('firma URLs de lectura que caducan, también con un servicio compatible', async () => {
    const storage = new S3PhotoStorage({
      bucket: 'fotos',
      region: 'eu-west-1',
      endpoint: 'http://minio.test:9000',
      forcePathStyle: true,
      credentials: { accessKeyId: 'AKIDEXAMPLE', secretAccessKey: 'secret' },
    });
    const url = new URL(await storage.signedUrl('0123456789abcdef0123456789abcdef.webp', 300));
    storage.destroy();

    expect(url.origin).toBe('http://minio.test:9000');
    expect(url.pathname).toBe('/fotos/0123456789abcdef0123456789abcdef.webp');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
  });
});
