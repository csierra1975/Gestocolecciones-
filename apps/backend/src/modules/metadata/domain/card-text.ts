/** Para comparar nombres de cartas: sin tildes ni mayúsculas. */
export function foldCardName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Coloca primero las cartas que se llaman justo como lo buscado, después las que empiezan igual y
 * al final las que solo lo contienen; dentro de cada grupo respeta el orden recibido.
 */
export function rankByName<T>(
  cards: readonly T[],
  text: string,
  namesOf: (card: T) => readonly string[],
): T[] {
  const wanted = foldCardName(text);
  const rank = (card: T): number => {
    const names = namesOf(card).map(foldCardName);
    if (names.includes(wanted)) return 0;
    return names.some((name) => name.startsWith(wanted)) ? 1 : 2;
  };
  return cards
    .map((card) => ({ card, rank: rank(card) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ card }) => card);
}
