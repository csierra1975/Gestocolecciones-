import { aUser } from '../testing/user.builder.js';
import { Email } from './email.js';
import { User } from './user.js';

const now = new Date('2026-05-01T10:00:00.000Z');

describe('User', () => {
  it('nace con rol user, activo y con el email sin verificar', () => {
    const email = Email.create('ada@example.com');
    if (!email.ok) throw new Error();

    const user = User.register({
      id: 'u1',
      email: email.value,
      passwordHash: 'hash',
      locale: 'en',
      now,
    });

    expect(user.role).toBe('user');
    expect(user.hasRole('admin')).toBe(false);
    expect(user.isActive).toBe(true);
    expect(user.isEmailVerified).toBe(false);
    expect(user.locale).toBe('en');
    expect(user.createdAt).toEqual(now);
    expect(user.updatedAt).toEqual(now);
  });

  it('verifica el email una sola vez y conserva la primera fecha', () => {
    const user = aUser().build();
    user.verifyEmail(now);
    user.verifyEmail(new Date('2026-06-01T00:00:00.000Z'));

    expect(user.isEmailVerified).toBe(true);
    expect(user.emailVerifiedAt).toEqual(now);
    expect(user.updatedAt).toEqual(now);
  });

  it('cambia el hash de la contraseña', () => {
    const user = aUser().build();
    user.changePassword('nuevo-hash', now);
    expect(user.passwordHash).toBe('nuevo-hash');
    expect(user.updatedAt).toEqual(now);
  });

  it('una cuenta desactivada no está activa', () => {
    expect(aUser().withStatus('disabled').build().isActive).toBe(false);
  });

  it('el snapshot es una copia y no permite mutar el agregado', () => {
    const user = aUser().withRole('admin').build();
    const snapshot = user.toSnapshot();
    expect(snapshot.role).toBe('admin');
    expect(user.hasRole('admin')).toBe(true);
    expect(snapshot).not.toBe(user.toSnapshot());
  });

  it('cambia de rol y solo toca la fecha si de verdad cambia', () => {
    const user = aUser().build();
    const now = new Date('2026-02-01T00:00:00.000Z');
    user.changeRole('moderator', now);
    expect(user.role).toBe('moderator');
    expect(user.updatedAt).toEqual(now);

    user.changeRole('moderator', new Date('2026-03-01T00:00:00.000Z'));
    expect(user.updatedAt).toEqual(now);
  });
});
