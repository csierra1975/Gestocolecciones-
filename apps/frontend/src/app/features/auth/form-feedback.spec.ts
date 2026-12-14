import { FormControl } from '@angular/forms';
import { email, minLength, required } from '../../shared/forms/validators';
import { errorKey, fieldErrorKey, safeReturnUrl } from './form-feedback';

describe('form-feedback', () => {
  it.each([
    [undefined, '/'],
    ['/account', '/account'],
    ['/collections?page=2', '/collections?page=2'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['https://evil.example', '/'],
  ])('safeReturnUrl(%s) solo admite rutas internas', (url, expected) => {
    expect(safeReturnUrl(url)).toBe(expected);
  });

  it('muestra los errores locales solo tras tocar el campo o enviar', () => {
    const control = new FormControl('', [required, email]);

    expect(fieldErrorKey(control, false, undefined)).toBeNull();
    expect(fieldErrorKey(control, true, undefined)).toBe('fieldErrors.required');

    control.setValue('no-es-un-email');
    control.markAsTouched();
    expect(fieldErrorKey(control, false, undefined)).toBe('fieldErrors.invalid_email');
  });

  it('traduce minlength al mismo código que usa el backend', () => {
    const control = new FormControl('corta', [minLength(12)]);
    expect(fieldErrorKey(control, true, undefined)).toBe('fieldErrors.password_too_short');
  });

  it('muestra el error del backend y uno genérico si el código no se conoce', () => {
    const control = new FormControl('una contraseña larga');

    expect(fieldErrorKey(control, true, 'password_breached')).toBe('fieldErrors.password_breached');
    expect(fieldErrorKey(control, true, 'too_small')).toBe('fieldErrors.invalid');
  });

  it('los códigos de error desconocidos caen en el genérico', () => {
    expect(errorKey('invalid_credentials')).toBe('errors.invalid_credentials');
    expect(errorKey('something_new')).toBe('errors.unexpected_error');
  });
});
