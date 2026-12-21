/** Máximo de etiquetas por búsqueda: más no afina y alarga la consulta. */
export const GAME_TAGS_MAX = 5;
export const GAME_TAG_MAX_LENGTH = 40;
/**
 * Candidatos que se piden al proveedor cuando se filtra por etiquetas: el filtro se aplica
 * después, así que hace falta un margen para que, tras descartar, sigan quedando resultados.
 * 40 es el máximo por página de RAWG; IGDB admite más.
 */
export const TAGGED_SEARCH_POOL = 40;

/**
 * Forma comparable de una etiqueta: sin mayúsculas, sin tildes y con los separadores
 * reducidos a un espacio («Shoot 'em up» y «shoot-em-up» son la misma).
 */
export function normalizeTag(tag: string): string {
  return tag
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * ¿Tiene el juego todas las etiquetas pedidas? Cada etiqueta pedida encaja con una del juego
 * si está contenida en ella como palabras completas («stealth» encaja con «stealth action»,
 * pero «action» no encaja con «interaction»). Sin etiquetas pedidas, todo encaja.
 */
export function hasAllTags(gameTags: readonly string[], wanted: readonly string[]): boolean {
  if (wanted.length === 0) return true;
  const own = gameTags.map((tag) => ` ${normalizeTag(tag)} `);
  return wanted.every((tag) => {
    const needle = ` ${normalizeTag(tag)} `;
    return own.some((candidate) => candidate.includes(needle));
  });
}

/** Los juegos con todas las etiquetas, en el mismo orden, hasta `limit`. */
export function filterByTags<T extends { readonly tags: readonly string[] }>(
  games: readonly T[],
  wanted: readonly string[],
  limit: number,
): T[] {
  return games.filter((game) => hasAllTags(game.tags, wanted)).slice(0, limit);
}

/** Etiquetas sin repetir (comparadas en su forma normalizada), conservando la primera grafía. */
export function uniqueTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of tags) {
    const trimmed = tag.trim();
    const key = normalizeTag(trimmed);
    if (key === '' || seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}
