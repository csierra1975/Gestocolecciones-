import { decodeBase32, encodeBase32, hotp, Rfc6238Totp } from './rfc6238-totp.js';

// Secreto de los vectores de prueba de la RFC 6238 (apéndice B) para SHA-1.
const RFC_SECRET = Buffer.from('12345678901234567890');
const RFC_SECRET_BASE32 = encodeBase32(RFC_SECRET);

describe('Rfc6238Totp', () => {
  const totp = new Rfc6238Totp('Gestocolecciones');

  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130'],
  ])('cumple el vector de la RFC en t=%i', (seconds, expected) => {
    expect(hotp(RFC_SECRET, Math.floor(seconds / 30), 8)).toBe(expected);
  });

  it('acepta el código del paso actual y uno de desfase a cada lado, y devuelve el paso', () => {
    const now = new Date(1111111109 * 1000);
    const step = Math.floor(1111111109 / 30);
    const codeAt = (offset: number) => hotp(RFC_SECRET, step + offset, 6);

    expect(totp.matchingStep(RFC_SECRET_BASE32, codeAt(0), now)).toBe(step);
    expect(totp.matchingStep(RFC_SECRET_BASE32, codeAt(-1), now)).toBe(step - 1);
    expect(totp.matchingStep(RFC_SECRET_BASE32, codeAt(1), now)).toBe(step + 1);
    expect(totp.matchingStep(RFC_SECRET_BASE32, codeAt(2), now)).toBeNull();
    expect(totp.matchingStep(RFC_SECRET_BASE32, 'abcdef', now)).toBeNull();
  });

  it('genera secretos de 160 bits en Base32 y la URI del QR', () => {
    const secret = totp.generateSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(decodeBase32(secret)).toHaveLength(20);
    expect(totp.generateSecret()).not.toBe(secret);

    const raw = totp.provisioningUri(secret, 'ada@example.com');
    expect(raw.startsWith('otpauth://totp/Gestocolecciones:ada%40example.com?')).toBe(true);
    const uri = new URL(raw);
    expect(Object.fromEntries(uri.searchParams)).toEqual({
      secret,
      issuer: 'Gestocolecciones',
      algorithm: 'SHA1',
      digits: '6',
      period: '30',
    });
  });

  it('Base32 va y vuelve, y rechaza símbolos fuera del alfabeto', () => {
    expect(encodeBase32(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
    expect(decodeBase32('mzxw6ytboi').toString()).toBe('foobar');
    expect(() => decodeBase32('MZXW1')).toThrow();
  });
});
