import { normalizeHeader, normalizeText, titleSimilarity } from './text-normalization.js';

describe('normalización de textos', () => {
  it('quita acentos, mayúsculas y signos', () => {
    expect(normalizeText('  ¡Pokémon: Edición  Escudo! ')).toBe('pokemon edicion escudo');
    expect(normalizeHeader('Código de barras')).toBe('codigo_de_barras');
    expect(normalizeHeader('cf. Mi Campo ')).toBe('cf.Mi Campo');
  });

  it('puntúa el parecido de títulos de 0 a 1', () => {
    expect(titleSimilarity('ICO', 'Ico')).toBe(1);
    expect(titleSimilarity('Shadow of the Colosus', 'Shadow of the Colossus')).toBeGreaterThan(0.9);
    expect(titleSimilarity('Ico', 'Shadow of the Colossus')).toBeLessThan(0.3);
    expect(titleSimilarity('', 'Ico')).toBe(0);
  });
});
