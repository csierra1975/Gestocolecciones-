import { COUNTRY_CODES, countryName, countryOptions } from './countries';

describe('países', () => {
  it('nombra los países en el idioma de la interfaz y los ordena', () => {
    expect(countryName('ES', 'es')).toBe('España');
    expect(countryName('ES', 'en')).toBe('Spain');
    const options = countryOptions('es');
    expect(options).toHaveLength(COUNTRY_CODES.length);
    const labels = options.map((o) => o.label);
    expect(labels).toEqual([...labels].sort(new Intl.Collator('es').compare));
    expect(new Set(COUNTRY_CODES).size).toBe(COUNTRY_CODES.length);
  });
});
