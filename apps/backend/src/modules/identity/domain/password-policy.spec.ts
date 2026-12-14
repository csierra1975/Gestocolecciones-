import { checkPasswordPolicy, PASSWORD_MAX_LENGTH } from './password-policy.js';

describe('checkPasswordPolicy', () => {
  it('acepta 12 caracteres sin exigir composición', () => {
    expect(checkPasswordPolicy('aaaaaaaaaaaa').ok).toBe(true);
  });

  it('rechaza menos de 12 caracteres', () => {
    const result = checkPasswordPolicy('corta');
    expect(!result.ok && result.error.issues[0]).toEqual({
      path: 'password',
      code: 'password_too_short',
    });
  });

  it('cuenta puntos de código y no unidades UTF-16', () => {
    // 6 emojis son 12 unidades UTF-16 pero solo 6 caracteres.
    expect(checkPasswordPolicy('😀😀😀😀😀😀').ok).toBe(false);
    expect(checkPasswordPolicy('ñandúñandúñá').ok).toBe(true);
  });

  it('rechaza contraseñas demasiado largas', () => {
    const result = checkPasswordPolicy('x'.repeat(PASSWORD_MAX_LENGTH + 1), 'newPassword');
    expect(!result.ok && result.error.issues[0]).toEqual({
      path: 'newPassword',
      code: 'password_too_long',
    });
  });
});
