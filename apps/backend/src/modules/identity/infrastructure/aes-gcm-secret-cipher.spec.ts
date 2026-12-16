import { AesGcmSecretCipher } from './aes-gcm-secret-cipher.js';

describe('AesGcmSecretCipher', () => {
  const cipher = new AesGcmSecretCipher(Buffer.alloc(32, 1));

  it('cifra con IV aleatorio y descifra lo mismo', () => {
    const first = cipher.encrypt('JBSWY3DPEHPK3PXP');
    const second = cipher.encrypt('JBSWY3DPEHPK3PXP');

    expect(first).toMatch(/^v1\./);
    expect(first).not.toContain('JBSWY3DPEHPK3PXP');
    expect(first).not.toBe(second);
    expect(cipher.decrypt(first)).toBe('JBSWY3DPEHPK3PXP');
  });

  it('falla con otra clave, con datos manipulados o con otro formato', () => {
    const encrypted = cipher.encrypt('secreto');
    const other = AesGcmSecretCipher.fromBase64(Buffer.alloc(32, 2).toString('base64'));
    const [version, iv, tag, data = ''] = encrypted.split('.');
    const tampered = [version, iv, tag, `${data.startsWith('A') ? 'B' : 'A'}${data.slice(1)}`];

    expect(() => other.decrypt(encrypted)).toThrow();
    expect(() => cipher.decrypt(tampered.join('.'))).toThrow();
    expect(() => cipher.decrypt('v2.a.b.c')).toThrow(/formato/);
  });

  it('exige una clave de 32 bytes', () => {
    expect(() => new AesGcmSecretCipher(Buffer.alloc(16))).toThrow(/32 bytes/);
  });
});
