import { extractVoiceClues, rankByVoice } from './voice-text.js';

describe('extractVoiceClues', () => {
  it('separa título, plataforma, estado y formato de una frase completa', () => {
    const clues = extractVoiceClues(
      'Tengo el Metal Gear Solid Master Collection volumen 2 de la Play 5 y está precintado, en físico.',
    );

    expect(clues).toEqual({
      title: 'Metal Gear Solid Master Collection Vol. 2',
      platformSlug: 'ps5',
      releaseYear: null,
      edition: null,
      format: 'physical',
      completeness: 'sealed',
    });
  });

  it('reconoce la edición delante del título y el año de lanzamiento', () => {
    const clues = extractVoiceClues(
      "Tengo la edición coleccionista del Marvel's Spider-Man 2, la que salió en el 2023.",
    );

    expect(clues).toMatchObject({
      title: "Marvel's Spider-Man 2",
      edition: 'Coleccionista',
      releaseYear: 2023,
      platformSlug: null,
    });
  });

  it('reconoce la edición detrás del título, también en inglés', () => {
    expect(extractVoiceClues('The Witcher 3 Game of the Year Edition para PS4')).toMatchObject({
      title: 'The Witcher 3',
      edition: 'Game of the Year',
      platformSlug: 'ps4',
    });
    expect(extractVoiceClues('Halo 3 edición limitada de la Xbox 360 en caja')).toMatchObject({
      title: 'Halo 3',
      edition: 'Limitada',
      platformSlug: 'xbox-360',
      completeness: 'boxed',
    });
  });

  it('acepta una edición que no conoce si va al principio', () => {
    expect(extractVoiceClues('La edición Kratos del God of War de PS3')).toMatchObject({
      title: 'God of War',
      edition: 'Kratos',
      platformSlug: 'ps3',
    });
  });

  it('distingue las plataformas parecidas', () => {
    const slug = (text: string) => extractVoiceClues(text).platformSlug;

    expect(slug('Mario Kart World para la Switch 2')).toBe('switch-2');
    expect(slug('Zelda Breath of the Wild de Nintendo Switch')).toBe('switch');
    expect(slug('Forza Horizon 5 de Xbox Series X')).toBe('xbox-series');
    expect(slug('Pokémon Rojo de la Game Boy')).toBe('gb');
    expect(slug('Pokémon Esmeralda de la Game Boy Advance')).toBe('gba');
    expect(slug('Final Fantasy VII de la PlayStation 1')).toBe('ps1');
    expect(slug('Uncharted de la play tres')).toBe('ps3');
  });

  it('un año sin conector es parte del título', () => {
    expect(extractVoiceClues('FIFA 2004 de PS2')).toMatchObject({
      title: 'FIFA 2004',
      releaseYear: null,
      platformSlug: 'ps2',
    });
  });

  it('reconoce el formato digital y el estado suelto o completo', () => {
    expect(extractVoiceClues('Hades en digital para Switch')).toMatchObject({
      title: 'Hades',
      format: 'digital',
      completeness: null,
    });
    expect(extractVoiceClues('Super Mario 64 solo el cartucho')).toMatchObject({
      title: 'Super Mario 64',
      completeness: 'loose',
    });
    expect(
      extractVoiceClues('Chrono Trigger de Super Nintendo completo con caja y manual'),
    ).toMatchObject({ title: 'Chrono Trigger', platformSlug: 'snes', completeness: 'complete' });
  });

  it('un juego precintado es físico aunque no se diga', () => {
    expect(extractVoiceClues('Okami precintado').format).toBe('physical');
  });

  it('quita las muletillas del principio y los conectores del final', () => {
    expect(extractVoiceClues('Pues también tengo el juego del Ico, y ya').title).toBe('Ico');
    expect(extractVoiceClues('Bueno, apunta Shenmue de la Dreamcast').title).toBe('Shenmue');
  });

  it('sin título reconocible devuelve null y conserva los detalles', () => {
    expect(extractVoiceClues('Tengo uno de la Play 5 precintado')).toEqual({
      title: null,
      platformSlug: 'ps5',
      releaseYear: null,
      edition: null,
      format: 'physical',
      completeness: 'sealed',
    });
    expect(extractVoiceClues('').title).toBeNull();
  });

  it('respeta las abreviaturas y la puntuación de los títulos', () => {
    expect(extractVoiceClues('Dr. Mario de NES').title).toBe('Dr. Mario');
    expect(extractVoiceClues('Zelda: Ocarina of Time de la Nintendo 64').title).toBe(
      'Zelda: Ocarina of Time',
    );
  });

  it('acorta títulos muy largos sin cortar palabras', () => {
    const title = extractVoiceClues(`Tengo el ${'palabra '.repeat(30)}`).title ?? '';

    expect(title.length).toBeLessThanOrEqual(100);
    expect(title.endsWith('palabra')).toBe(true);
  });
});

describe('rankByVoice', () => {
  const game = (title: string, releaseYear: number | null, platformIds: string[] = []) => ({
    title,
    releaseYear,
    platformIds,
  });

  it('pone primero el del año dicho, luego el de un año de diferencia', () => {
    const games = [
      game('Spider-Man', 2018),
      game('Spider-Man 2', 2024),
      game('Spider-Man 2', 2023),
    ];

    const ranked = rankByVoice(games, { releaseYear: 2023, platformId: null, edition: null });

    expect(ranked.map((g) => g.releaseYear)).toEqual([2023, 2024, 2018]);
  });

  it('suma la plataforma y la edición que aparece en el título', () => {
    const games = [
      game('Halo 3', 2007, ['xbox']),
      game('Halo 3 Limited Edition', 2007, ['x360']),
      game('Halo 3', 2007, ['x360']),
    ];

    const ranked = rankByVoice(games, {
      releaseYear: 2007,
      platformId: 'x360',
      edition: 'Limited',
    });

    expect(ranked).toEqual([games[1], games[2], games[0]]);
  });

  it('sin preferencias respeta el orden del buscador', () => {
    const games = [game('B', null), game('A', 2001)];

    expect(rankByVoice(games, { releaseYear: null, platformId: null, edition: null })).toEqual(
      games,
    );
  });
});
