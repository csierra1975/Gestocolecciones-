import { clip, SHARE_TONES, toneFor } from './share-card.js';

describe('share-card', () => {
  it('da siempre el mismo tono a un identificador', () => {
    const id = '01940000-0000-7000-8000-000000000001';
    expect(toneFor(id)).toBe(toneFor(id));
    expect(SHARE_TONES).toContain(toneFor(id));
  });

  it('recorta con puntos suspensivos y aplana los saltos de línea', () => {
    expect(clip('hola\n\n mundo', 20)).toBe('hola mundo');
    expect(clip('abcdefghij', 5)).toBe('abcd…');
  });
});
