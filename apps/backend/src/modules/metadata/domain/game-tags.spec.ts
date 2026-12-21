import { filterByTags, hasAllTags, normalizeTag, uniqueTags } from './game-tags.js';

describe('etiquetas de juegos', () => {
  it('normaliza mayúsculas, tildes y separadores', () => {
    expect(normalizeTag("  Shoot 'em-up ")).toBe('shoot em up');
    expect(normalizeTag('Acción')).toBe('accion');
  });

  it('encaja si cada etiqueta pedida está contenida en alguna del juego', () => {
    const tags = ['Stealth action', 'Single player', 'Third person'];
    expect(hasAllTags(tags, ['stealth', 'single-player'])).toBe(true);
    expect(hasAllTags(tags, ['stealth', 'multiplayer'])).toBe(false);
    expect(hasAllTags(['Interaction'], ['action'])).toBe(false);
    expect(hasAllTags([], [])).toBe(true);
    expect(hasAllTags([], ['stealth'])).toBe(false);
  });

  it('filtra conservando el orden y corta en el límite', () => {
    const games = [
      { id: 1, tags: ['Shooter'] },
      { id: 2, tags: ['Puzzle'] },
      { id: 3, tags: ['Shooter', 'Horror'] },
      { id: 4, tags: ['Shooter'] },
    ];
    expect(filterByTags(games, ['shooter'], 2).map((g) => g.id)).toEqual([1, 3]);
    expect(filterByTags(games, [], 10)).toHaveLength(4);
  });

  it('quita repetidas y vacías conservando la primera grafía', () => {
    expect(uniqueTags(['Shooter', ' shooter ', '', '  ', 'Horror'])).toEqual(['Shooter', 'Horror']);
  });
});
