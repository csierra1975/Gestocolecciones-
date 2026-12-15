import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { PhotoStorage } from '../../application/ports/photo-storage.js';

export interface S3PhotoStorageOptions {
  readonly bucket: string;
  readonly region: string;
  /** Solo para servicios compatibles (MinIO, R2...). */
  readonly endpoint?: string;
  readonly forcePathStyle: boolean;
  /** Sin claves, la cadena de credenciales estándar (rol de IAM, variables de AWS...). */
  readonly credentials?: { readonly accessKeyId: string; readonly secretAccessKey: string };
}

/**
 * Fotos en un bucket privado de S3 o compatible. Se leen con URLs prefirmadas de GET que
 * caducan; el bucket no necesita (ni debe tener) acceso público.
 */
export class S3PhotoStorage implements PhotoStorage {
  private readonly client: S3Client;

  constructor(private readonly options: S3PhotoStorageOptions) {
    const config: S3ClientConfig = {
      region: options.region,
      forcePathStyle: options.forcePathStyle,
      ...(options.endpoint ? { endpoint: options.endpoint } : {}),
      ...(options.credentials ? { credentials: { ...options.credentials } } : {}),
    };
    this.client = new S3Client(config);
  }

  async put(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.options.bucket,
        Key: key,
        Body: bytes,
        ContentType: contentType,
        CacheControl: 'private, max-age=31536000, immutable',
      }),
    );
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.options.bucket, Key: key }));
  }

  signedUrl(key: string, ttlSeconds: number): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.options.bucket, Key: key }),
      { expiresIn: ttlSeconds },
    );
  }

  destroy(): void {
    this.client.destroy();
  }
}
