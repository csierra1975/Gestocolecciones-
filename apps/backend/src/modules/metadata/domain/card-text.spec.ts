import { foldCardName, rankByName } from './card-text.js';

describe('nombres de cartas', () => {
  it('compara sin tildes ni mayúsculas', () => {
    expect(foldCardName(' Relámpago ')).toBe('relampago');
  });

  it('pone primero el nombre exacto en cualquier idioma y respeta el orden recibido', () => {
    const cards = [
      ['Raichu y Pikachu'],
      ['Pikachu ex'],
      ['Ratón', 'Pikachu'],
      ['PIKACHU', 'segundo'],
    ];
    expect(rankByName(cards, 'pikachu', (names) => names)).toEqual([
      cards[2],
      cards[3],
      cards[1],
      cards[0],
    ]);
  });
});
