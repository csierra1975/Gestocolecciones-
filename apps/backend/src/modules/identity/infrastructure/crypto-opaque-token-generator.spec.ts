import { CryptoOpaqueTokenGenerator } from './crypto-opaque-token-generator.js';

describe('CryptoOpaqueTokenGenerator', () => {
  const generator = new CryptoOpaqueTokenGenerator();

  it('genera tokens de 256 bits en base64url, distintos cada vez', () => {
    const a = generator.generate();
    const b = generator.generate();
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.token).not.toBe(b.token);
  });

  it('guarda el SHA-256 del token, nunca el token', () => {
    const { token, hash } = generator.generate();
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
    expect(generator.hash(token)).toBe(hash);
  });
});
