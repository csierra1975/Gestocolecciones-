import { detectInitialLang } from './i18n';

describe('detectInitialLang', () => {
  it('usa el idioma del navegador si está soportado', () => {
    expect(detectInitialLang('en-GB')).toBe('en');
  });

  it('cae a español en otro caso', () => {
    expect(detectInitialLang('fr-FR')).toBe('es');
    expect(detectInitialLang(undefined)).toBe('es');
  });
});
