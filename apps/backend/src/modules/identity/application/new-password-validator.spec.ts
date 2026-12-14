import { FakeBreachedPasswordChecker } from '../testing/fake-breached-password-checker.js';
import { NewPasswordValidator } from './new-password-validator.js';

describe('NewPasswordValidator', () => {
  const validator = new NewPasswordValidator(new FakeBreachedPasswordChecker(['password1234']));

  it('acepta una contraseña larga que no está filtrada', async () => {
    expect((await validator.validate('caballo correcto pila grapa')).ok).toBe(true);
  });

  it('rechaza una contraseña filtrada', async () => {
    const result = await validator.validate('password1234');
    expect(!result.ok && result.error.issues).toEqual([
      { path: 'password', code: 'password_breached' },
    ]);
  });

  it('aplica la política local antes de consultar filtraciones', async () => {
    const checker = new FakeBreachedPasswordChecker();
    const spy = vi.spyOn(checker, 'isBreached');

    const result = await new NewPasswordValidator(checker).validate('corta', 'newPassword');

    expect(!result.ok && result.error.issues[0]?.code).toBe('password_too_short');
    expect(spy).not.toHaveBeenCalled();
  });
});
