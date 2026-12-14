import { SignJWT } from 'jose';
import {
  ACCESS_TOKEN_AUDIENCE,
  exportAccessTokenKeys,
  generateAccessTokenKeys,
  importAccessTokenKeys,
  JoseAccessTokens,
  type AccessTokenKeys,
} from './jose-access-tokens.js';

describe('JoseAccessTokens', () => {
  let keys: AccessTokenKeys;
  let tokens: JoseAccessTokens;

  beforeAll(async () => {
    keys = await generateAccessTokenKeys();
    tokens = new JoseAccessTokens({ keys, issuer: 'gesto-test', ttlSeconds: 900 });
  });

  it('emite un JWT EdDSA de 15 minutos que se verifica', async () => {
    const now = new Date();
    const issued = await tokens.issue({ userId: 'u1', role: 'admin' }, now);

    const [header] = issued.token.split('.');
    expect(JSON.parse(Buffer.from(header!, 'base64url').toString())).toEqual({
      alg: 'EdDSA',
      typ: 'at+jwt',
    });
    expect(issued.expiresAt.getTime() - now.getTime()).toBeLessThanOrEqual(900_000);
    expect(await tokens.verify(issued.token)).toEqual({ userId: 'u1', role: 'admin' });
  });

  it('rechaza un token caducado', async () => {
    const issued = await tokens.issue(
      { userId: 'u1', role: 'user' },
      new Date(Date.now() - 3_600_000),
    );
    expect(await tokens.verify(issued.token)).toBeNull();
  });

  it('rechaza un token firmado con otra clave', async () => {
    const other = new JoseAccessTokens({
      keys: await generateAccessTokenKeys(),
      issuer: 'gesto-test',
      ttlSeconds: 900,
    });
    const issued = await other.issue({ userId: 'u1', role: 'user' }, new Date());
    expect(await tokens.verify(issued.token)).toBeNull();
  });

  it('rechaza otro emisor, un rol desconocido o basura', async () => {
    const foreign = new JoseAccessTokens({ keys, issuer: 'otro', ttlSeconds: 900 });
    const issued = await foreign.issue({ userId: 'u1', role: 'user' }, new Date());
    expect(await tokens.verify(issued.token)).toBeNull();

    const forged = await new SignJWT({ role: 'superadmin' })
      .setProtectedHeader({ alg: 'EdDSA', typ: 'at+jwt' })
      .setSubject('u1')
      .setIssuer('gesto-test')
      .setAudience(ACCESS_TOKEN_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(keys.privateKey);
    expect(await tokens.verify(forged)).toBeNull();

    expect(await tokens.verify('no.es.un-jwt')).toBeNull();
  });

  it('importa claves PEM, con \\n escapados o en base64', async () => {
    const { privatePem, publicPem } = await exportAccessTokenKeys(keys);
    const escaped = await importAccessTokenKeys(
      privatePem.replace(/\n/g, '\\n'),
      publicPem.replace(/\n/g, '\\n'),
    );
    const base64 = await importAccessTokenKeys(
      Buffer.from(privatePem).toString('base64'),
      Buffer.from(publicPem).toString('base64'),
    );
    const issued = await new JoseAccessTokens({
      keys: escaped,
      issuer: 'gesto-test',
      ttlSeconds: 900,
    }).issue({ userId: 'u1', role: 'user' }, new Date());
    const verifier = new JoseAccessTokens({ keys: base64, issuer: 'gesto-test', ttlSeconds: 900 });
    expect(await verifier.verify(issued.token)).toEqual({ userId: 'u1', role: 'user' });
  });
});
