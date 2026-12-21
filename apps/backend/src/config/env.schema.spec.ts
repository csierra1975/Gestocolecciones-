import { InvalidConfigError, loadConfig, resolveTrustProxy } from './env.schema.js';

const validEnv = {
  NODE_ENV: 'development',
  CORS_ORIGINS: 'http://localhost:4200, https://app.example.com',
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
};

describe('loadConfig', () => {
  it('aplica valores por defecto y convierte tipos', () => {
    const config = loadConfig({ ...validEnv, PORT: '8080' });
    expect(config.PORT).toBe(8080);
    expect(config.CORS_ORIGINS).toEqual(['http://localhost:4200', 'https://app.example.com']);
  });

  it('no arranca sin NODE_ENV: nunca se cae a los valores de desarrollo', () => {
    expect(() => loadConfig({ ...validEnv, NODE_ENV: undefined })).toThrow(/NODE_ENV/);
    expect(() => loadConfig({ ...validEnv, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  it('acepta los tres entornos', () => {
    const config = loadConfig(validEnv);
    expect(config.NODE_ENV).toBe('development');
    expect(config.CORS_ORIGINS).toEqual(['http://localhost:4200', 'https://app.example.com']);
  });

  it('no arranca si falta una variable obligatoria y no filtra valores', () => {
    const run = () => loadConfig({ ...validEnv, DATABASE_URL: undefined });
    expect(run).toThrow(InvalidConfigError);
    expect(run).toThrow(/DATABASE_URL/);
  });

  it('rechaza URLs de un esquema inesperado', () => {
    expect(() => loadConfig({ ...validEnv, REDIS_URL: 'http://secret-host:6379' })).toThrow(
      /REDIS_URL/,
    );
  });

  it('exige SMTP, claves JWT y cookies Secure en producción', () => {
    const production = {
      ...validEnv,
      NODE_ENV: 'production',
      TRUST_PROXY: '1',
      SMTP_URL: 'smtps://user:pass@smtp.example.com:465',
      JWT_PRIVATE_KEY: 'private',
      JWT_PUBLIC_KEY: 'public',
      MEDIA_SIGNING_SECRET: 'm'.repeat(32),
      MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    };
    expect(loadConfig(production).SMTP_URL).toBe('smtps://user:pass@smtp.example.com:465');
    expect(() => loadConfig({ ...production, SMTP_URL: undefined })).toThrow(/SMTP_URL/);
    expect(() => loadConfig({ ...production, JWT_PUBLIC_KEY: undefined })).toThrow(
      /JWT_PRIVATE_KEY/,
    );
    expect(() => loadConfig({ ...production, COOKIE_SECURE: 'false' })).toThrow(/COOKIE_SECURE/);
    expect(() => loadConfig({ ...production, MFA_ENCRYPTION_KEY: undefined })).toThrow(
      /MFA_ENCRYPTION_KEY/,
    );
  });

  it('la clave de cifrado del segundo factor son 32 bytes en base64', () => {
    expect(loadConfig(validEnv).MFA_ENCRYPTION_KEY).toBeUndefined();
    expect(() =>
      loadConfig({ ...validEnv, MFA_ENCRYPTION_KEY: Buffer.alloc(16).toString('base64') }),
    ).toThrow(/MFA_ENCRYPTION_KEY/);
    expect(() => loadConfig({ ...validEnv, MFA_ENCRYPTION_KEY: 'no es base64!' })).toThrow(
      /MFA_ENCRYPTION_KEY/,
    );
  });

  it('limita la vida del token de acceso a 15 minutos', () => {
    expect(loadConfig(validEnv).JWT_ACCESS_TTL_SECONDS).toBe(900);
    expect(() => loadConfig({ ...validEnv, JWT_ACCESS_TTL_SECONDS: '3600' })).toThrow(
      /JWT_ACCESS_TTL_SECONDS/,
    );
  });

  it('rechaza SMTP_URL con un esquema inesperado', () => {
    expect(() => loadConfig({ ...validEnv, SMTP_URL: 'http://mail.example.com' })).toThrow(
      /SMTP_URL/,
    );
  });

  it('interpreta TRUST_PROXY como booleano, saltos o lista de IPs', () => {
    expect(loadConfig({ ...validEnv, TRUST_PROXY: 'true' }).TRUST_PROXY).toBe(true);
    expect(loadConfig({ ...validEnv, TRUST_PROXY: 'false' }).TRUST_PROXY).toBe(false);
    expect(loadConfig({ ...validEnv, TRUST_PROXY: '2' }).TRUST_PROXY).toBe(2);
    expect(loadConfig({ ...validEnv, TRUST_PROXY: '10.0.0.0/8, 127.0.0.1' }).TRUST_PROXY).toEqual([
      '10.0.0.0/8',
      '127.0.0.1',
    ]);
    expect(() => loadConfig({ ...validEnv, TRUST_PROXY: '0' })).toThrow(/TRUST_PROXY/);
  });

  it('en producción exige TRUST_PROXY; fuera, sin valor, no confía en ningún proxy', () => {
    const production = {
      ...validEnv,
      NODE_ENV: 'production',
      TRUST_PROXY: '1',
      SMTP_URL: 'smtp://smtp.example.com:587',
      JWT_PRIVATE_KEY: 'private',
      JWT_PUBLIC_KEY: 'public',
      MEDIA_SIGNING_SECRET: 'm'.repeat(32),
      MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    };
    expect(() => loadConfig({ ...production, TRUST_PROXY: undefined })).toThrow(/TRUST_PROXY/);
    expect(resolveTrustProxy(loadConfig(production))).toBe(1);
    expect(resolveTrustProxy(loadConfig(validEnv))).toBe(false);
    expect(resolveTrustProxy(loadConfig({ ...production, TRUST_PROXY: '3' }))).toBe(3);
  });

  it('exige las dos credenciales de IGDB o ninguna', () => {
    expect(loadConfig(validEnv).IGDB_CLIENT_ID).toBeUndefined();
    expect(
      loadConfig({ ...validEnv, IGDB_CLIENT_ID: 'id', IGDB_CLIENT_SECRET: 'secret' })
        .IGDB_CLIENT_ID,
    ).toBe('id');
    expect(() => loadConfig({ ...validEnv, IGDB_CLIENT_ID: 'id' })).toThrow(/IGDB_CLIENT_ID/);
    expect(
      loadConfig({ ...validEnv, IGDB_CLIENT_ID: '', IGDB_CLIENT_SECRET: ' ' }).IGDB_CLIENT_ID,
    ).toBeUndefined();
  });

  it('exige las dos credenciales de Google o ninguna', () => {
    expect(loadConfig(validEnv).GOOGLE_CLIENT_ID).toBeUndefined();
    expect(
      loadConfig({ ...validEnv, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'otro' })
        .GOOGLE_CLIENT_ID,
    ).toBe('id');
    expect(() => loadConfig({ ...validEnv, GOOGLE_CLIENT_SECRET: 'otro' })).toThrow(
      /GOOGLE_CLIENT_ID/,
    );
  });

  it('fotos: disco local por defecto; en producción pide la clave de firma; S3 pide el bucket', () => {
    expect(loadConfig(validEnv)).toMatchObject({
      MEDIA_STORAGE: 'local',
      MEDIA_URL_TTL_SECONDS: 300,
    });
    const production = {
      ...validEnv,
      NODE_ENV: 'production',
      TRUST_PROXY: '1',
      SMTP_URL: 'smtp://smtp.example.com:587',
      JWT_PRIVATE_KEY: 'private',
      JWT_PUBLIC_KEY: 'public',
      MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    };
    expect(() => loadConfig(production)).toThrow(/MEDIA_SIGNING_SECRET/);
    expect(() => loadConfig({ ...production, MEDIA_SIGNING_SECRET: 'corta' })).toThrow(
      /MEDIA_SIGNING_SECRET/,
    );
    expect(() => loadConfig({ ...production, MEDIA_STORAGE: 's3' })).toThrow(/S3_BUCKET/);
    expect(loadConfig({ ...production, MEDIA_STORAGE: 's3', S3_BUCKET: 'fotos' }).S3_BUCKET).toBe(
      'fotos',
    );
    expect(() =>
      loadConfig({ ...validEnv, MEDIA_STORAGE: 's3', S3_BUCKET: 'f', S3_ACCESS_KEY_ID: 'k' }),
    ).toThrow(/S3_ACCESS_KEY_ID/);
  });

  it('las variables de S3 vacías (como las deja Docker Compose) cuentan como ausentes', () => {
    const config = loadConfig({
      ...validEnv,
      S3_BUCKET: '',
      S3_ENDPOINT: '',
      S3_ACCESS_KEY_ID: '',
      S3_SECRET_ACCESS_KEY: '',
    });
    expect(config.S3_ENDPOINT).toBeUndefined();
    expect(() => loadConfig({ ...validEnv, S3_ENDPOINT: 'no es una url' })).toThrow(/S3_ENDPOINT/);
  });
});
