import { extractCoverClues, type RecognizedLine } from './cover-text.js';

const line = (text: string, height: number, top: number, confidence = 90): RecognizedLine => ({
  text,
  height,
  top,
  confidence,
});

describe('extractCoverClues', () => {
  it('une las líneas grandes del título en orden de lectura y ofrece cada una por separado', () => {
    const clues = extractCoverClues([
      line('ODYSSEY', 60, 380),
      line('NINTENDO SWITCH', 20, 30),
      line('SUPER MARIO', 70, 270),
      line('PEGI 7', 15, 760),
    ]);

    expect(clues.titles).toEqual(['SUPER MARIO ODYSSEY', 'SUPER MARIO', 'ODYSSEY']);
    expect(clues.platformSlug).toBe('switch');
  });

  it('deja fuera del título el texto pequeño de la caja', () => {
    const clues = extractCoverClues([
      line('Shadow of the Colossus', 80, 100),
      line('Includes bonus material', 18, 600),
    ]);

    expect(clues.titles[0]).toBe('Shadow of the Colossus');
  });

  it('descarta lo leído con poca confianza y las líneas sin letras suficientes', () => {
    const clues = extractCoverClues([
      line('%%#@ ~~', 90, 10, 95),
      line('Zelda', 80, 50, 30),
      line('16', 40, 700),
      line('Okami', 50, 200),
    ]);

    expect(clues.titles).toEqual(['Okami']);
  });

  it('reconoce la plataforma más específica y sin tildes ni mayúsculas', () => {
    expect(extractCoverClues([line('Nintendo Switch 2', 20, 0)]).platformSlug).toBe('switch-2');
    expect(extractCoverClues([line('PlayStation®2', 20, 0)]).platformSlug).toBe('ps2');
    expect(extractCoverClues([line('XBOX 360', 20, 0)]).platformSlug).toBe('xbox-360');
    expect(extractCoverClues([line('Game Boy Advance', 20, 0)]).platformSlug).toBe('gba');
    expect(extractCoverClues([line('Metroid', 20, 0)]).platformSlug).toBeNull();
  });

  it('no propone como título una línea que solo es la marca de la plataforma', () => {
    const clues = extractCoverClues([line('PlayStation 2', 90, 0), line('Ico', 40, 300)]);

    expect(clues.titles).toEqual(['Ico']);
    expect(clues.platformSlug).toBe('ps2');
  });

  it('limpia símbolos sueltos, conserva tildes y no repite candidatos', () => {
    const clues = extractCoverClues([line('» Pokémon: Edición Oro «', 70, 0)]);

    expect(clues.titles).toEqual(['Pokémon: Edición Oro']);
  });

  it('acorta los títulos larguísimos sin partir palabras', () => {
    const long = Array.from({ length: 30 }, () => 'palabra').join(' ');
    const [title] = extractCoverClues([line(long, 50, 0)]).titles;

    expect(title?.length).toBeLessThanOrEqual(100);
    expect(title?.endsWith('palabra')).toBe(true);
  });

  it('sin texto legible no hay títulos', () => {
    expect(extractCoverClues([])).toEqual({ titles: [], platformSlug: null });
  });
});
