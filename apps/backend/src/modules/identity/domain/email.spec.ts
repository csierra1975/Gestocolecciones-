import { Email } from './email.js';

describe('Email', () => {
  it('normaliza espacios y mayúsculas', () => {
    const email = Email.create('  Ada.Lovelace@Example.COM ');
    expect(email.ok && email.value.value).toBe('ada.lovelace@example.com');
  });

  it.each(['', 'sin-arroba', 'a@b', 'a b@example.com', `${'a'.repeat(250)}@example.com`])(
    'rechaza %j como invalid_email',
    (raw) => {
      const email = Email.create(raw);
      expect(email.ok).toBe(false);
      expect(!email.ok && email.error.issues).toEqual([{ path: 'email', code: 'invalid_email' }]);
    },
  );

  it('compara por valor normalizado', () => {
    const a = Email.create('ada@example.com');
    const b = Email.create('ADA@example.com');
    expect(a.ok && b.ok && a.value.equals(b.value)).toBe(true);
  });

  it('enmascara el email para los logs', () => {
    const email = Email.create('ada@example.com');
    expect(email.ok && email.value.masked()).toBe('a***@example.com');
  });
});
