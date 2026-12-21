/**
 * De lo que una persona dice al dictar un juego («Tengo el Metal Gear Solid Master Collection
 * volumen 2 de la Play 5 y está precintado, en físico») a pistas para buscarlo y para
 * precargar su copia (ADR 072). Reglas en español, sin dependencias: lo que no se reconoce se
 * queda en el título, y la persona siempre puede corregir la búsqueda a mano.
 */

export type GameFormat = 'physical' | 'digital';
export type GameCompleteness = 'loose' | 'boxed' | 'complete' | 'sealed';

export interface VoiceClues {
  /** Título que buscar, sin muletillas, plataforma, año, edición ni estado. */
  readonly title: string | null;
  /** Slug de la plataforma del catálogo (`ps5`, `switch`...) si se dijo. */
  readonly platformSlug: string | null;
  /** Año de lanzamiento si se dijo («del 2023», «que salió en 2005»). */
  readonly releaseYear: number | null;
  /** Edición tal como se dijo («Coleccionista», «Game of the Year»). */
  readonly edition: string | null;
  readonly format: GameFormat | null;
  readonly completeness: GameCompleteness | null;
}

const MAX_TITLE_LENGTH = 100;
const MAX_EDITION_LENGTH = 60;
const MIN_TITLE_LETTERS = 2;

/**
 * Cómo se nombra cada plataforma al hablar, por slug del catálogo. Van de más específico a
 * menos («switch 2» antes que «switch», «xbox one» antes que «xbox»). Escritas como las deja
 * `comparable`: minúsculas, sin tildes ni signos.
 */
const SPOKEN_PLATFORMS: readonly (readonly [string, readonly string[]])[] = [
  [
    'ps5',
    [
      'playstation 5',
      'playstation5',
      'play station 5',
      'play 5',
      'ps5',
      'ps 5',
      'play cinco',
      'playstation cinco',
    ],
  ],
  [
    'ps4',
    [
      'playstation 4',
      'playstation4',
      'play station 4',
      'play 4',
      'ps4',
      'ps 4',
      'play cuatro',
      'playstation cuatro',
    ],
  ],
  [
    'ps3',
    [
      'playstation 3',
      'playstation3',
      'play station 3',
      'play 3',
      'ps3',
      'ps 3',
      'play tres',
      'playstation tres',
    ],
  ],
  [
    'ps2',
    [
      'playstation 2',
      'playstation2',
      'play station 2',
      'play 2',
      'ps2',
      'ps 2',
      'play dos',
      'playstation dos',
    ],
  ],
  ['ps-vita', ['playstation vita', 'play station vita', 'ps vita', 'psvita', 'vita']],
  ['psp', ['playstation portable', 'psp']],
  [
    'ps1',
    [
      'playstation 1',
      'play station 1',
      'play 1',
      'ps1',
      'ps 1',
      'psx',
      'ps one',
      'play uno',
      'playstation uno',
      'primera playstation',
      'primera play',
    ],
  ],
  ['switch-2', ['nintendo switch 2', 'switch 2', 'switch dos']],
  ['switch', ['nintendo switch', 'switch']],
  ['xbox-series', ['xbox series x', 'xbox series s', 'xbox series']],
  ['xbox-one', ['xbox one', 'xbox uno']],
  ['xbox-360', ['xbox 360', 'xbox trescientos sesenta']],
  ['xbox', ['xbox clasica', 'primera xbox', 'xbox']],
  ['3ds', ['nintendo 3ds', '3ds', 'tres ds']],
  ['nds', ['nintendo ds', 'ds']],
  ['gba', ['game boy advance', 'gameboy advance', 'gba']],
  ['gbc', ['game boy color', 'gameboy color', 'gbc']],
  ['gb', ['game boy', 'gameboy']],
  ['wii-u', ['wii u']],
  ['wii', ['wii']],
  ['gamecube', ['nintendo gamecube', 'gamecube', 'game cube']],
  ['n64', ['nintendo 64', 'n64', 'nintendo sesenta y cuatro']],
  ['snes', ['super nintendo', 'super nes', 'snes']],
  ['nes', ['nintendo nes', 'nes']],
  ['mega-drive', ['mega drive', 'megadrive', 'sega genesis']],
  ['master-system', ['master system']],
  ['saturn', ['sega saturn', 'saturn']],
  ['dreamcast', ['sega dreamcast', 'dreamcast']],
  ['game-gear', ['game gear']],
  ['atari-2600', ['atari 2600']],
  ['neo-geo-aes', ['neo geo', 'neogeo']],
  ['steam-deck', ['steam deck']],
  ['pc', ['pc', 'ordenador']],
];

/** Ediciones que se reconocen aunque vayan delante del título («la coleccionista del...»). */
const EDITIONS = [
  'game of the year',
  'goty',
  'coleccionista',
  'de coleccionista',
  'collector',
  'collectors',
  'limitada',
  'limited',
  'especial',
  'special',
  'deluxe',
  'de lujo',
  'definitiva',
  'definitive',
  'completa',
  'complete',
  'estandar',
  'standard',
  'gold',
  'de oro',
  'ultimate',
  'premium',
  'day one',
  'de lanzamiento',
  'launch',
  'aniversario',
  'anniversary',
  'steelbook',
  'signature',
  'legendaria',
  'legendary',
  'platinum',
  'essentials',
  'greatest hits',
  'players choice',
  'nintendo selects',
  'classics',
  'remasterizada',
  'remastered',
  'directors cut',
];

const alternatives = (phrases: readonly string[]): string =>
  [...phrases]
    .sort((a, b) => b.length - a.length)
    .map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');

const EDITION_KINDS = alternatives(EDITIONS);
/** Conectores con los que se encadenan los detalles: «y está», «que es», «lo tengo». */
const LINK = '(?:(?:y|que|pero|aunque) )?(?:(?:esta|es|viene|lo tengo|la tengo|tengo|lo compre) )?';

/** Estado de la copia, de más a menos completa. */
const COMPLETENESS_PATTERNS: readonly (readonly [GameCompleteness, RegExp])[] = [
  [
    'sealed',
    new RegExp(
      `${LINK}(?:todavia |aun )?(?:precintad[oa]s?|desprecintar|sin desprecintar|sin abrir|nuevo a estrenar|a estrenar|nuevo sin abrir)`,
    ),
  ],
  [
    'complete',
    new RegExp(
      `${LINK}(?:completo|completa)(?: con (?:su )?caja y (?:el |su )?manual)?|${LINK}con (?:su )?caja y (?:el |su )?manual`,
    ),
  ],
  ['boxed', new RegExp(`${LINK}(?:en|con) (?:su )?caja(?: (?:pero )?sin (?:el )?manual)?`)],
  ['loose', new RegExp(`${LINK}(?:suelto|suelta|solo (?:el )?(?:disco|cartucho)|sin caja)`)],
];

const FORMAT_PATTERNS: readonly (readonly [GameFormat, RegExp])[] = [
  ['physical', new RegExp(`${LINK}(?:en )?(?:formato |version |copia )?(?:fisico|fisica)`)],
  [
    'digital',
    new RegExp(
      `${LINK}(?:(?:en|formato|version|copia) (?:formato |version )?digital|descargado|descargada|de descarga|descarga digital)`,
    ),
  ],
];

/** «del 2023», «que salió en el 2005», «del año 1998». Sin conector, un año es del título (FIFA 2004). */
const YEAR_PATTERN =
  /(?:(?:(?:la|el|lo) )?(?:que )?(?:salio|sacaron|lanzaron|lanzado|lanzada|publicado|publicada|es|era) )?(?:en|del|de)(?: el)?(?: ano)? (19[7-9]\d|20[0-4]\d)|(?:del )?ano (19[7-9]\d|20[0-4]\d)/;

/** «la edición coleccionista del», «edición de lujo», «collector's edition». */
const EDITION_PATTERNS: readonly RegExp[] = [
  new RegExp(
    `(?:(?:la|una|en) )?(?:edicion|version) (?:de |del )?(${EDITION_KINDS})(?: (?:del|de))?`,
  ),
  new RegExp(`(?:(?:la|una) )?(${EDITION_KINDS}) edition`),
  // Al principio, una edición que no está en la lista: «la edición Kratos del God of War».
  /^(?:(?:tengo|he comprado|me he comprado) )?(?:(?:la|una) )?edicion ((?:\S+ ){0,3}?\S+) (?:del|de) /,
];

/** Lo que se dice antes del título: «pues tengo también el juego del...». */
const LEADING_FILLER =
  /^(?:(?:y|pues|vale|bueno|oye|mira|a ver|eh|em|ah|luego|despues|otro|otra|tambien|ademas|tengo|he comprado|me he comprado|compre|me compre|anade|anadir|apunta|apuntame|mete|quiero anadir|registra|agrega|anota) )*(?:(?:el|la|los|las|un|una|uno)(?: |$))?(?:(?:juego|videojuego) (?:de |del )?)?/;
/** Conectores que quedan colgando al final al quitar los detalles. */
const TRAILING_FILLER =
  /(?:(?:y|ya|que|esta|es|de|del|la|el|lo|en|con|para|pero|tambien|vale|gracias|eso|todo|nada mas)(?: |$))+$/;

/** Tokens que conservan su punto final («Vol.», «Dr. Mario»). */
const ABBREVIATIONS = new Set(['vol', 'dr', 'mr', 'st', 'jr', 'sr', 'ep']);

interface Token {
  /** Como se dijo (con mayúsculas y tildes), para el título y la edición. */
  readonly text: string;
  /** Minúsculas, sin tildes ni signos: para reconocer frases. */
  readonly key: string;
}

/** Minúsculas, sin tildes y solo letras y números. */
function comparable(word: string): string {
  return word
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function tokenize(transcript: string): Token[] {
  return transcript
    .normalize('NFC')
    .replace(/[,;!?¿¡«»"“”()[\]]/g, ' ')
    .split(/\s+/)
    .map((word) => {
      const key = comparable(word);
      const keepDot = ABBREVIATIONS.has(key);
      return { text: keepDot ? word : word.replace(/\.+$/, ''), key };
    })
    .filter((token) => token.key !== '');
}

/**
 * Busca `pattern` en los tokens que quedan y, si aparece, los quita. Devuelve los tokens
 * originales de cada grupo capturado (o `[]` si no hay grupos), o `null` si no aparece.
 */
function take(tokens: Token[], pattern: RegExp): Token[][] | null {
  const keys = tokens.map((token) => token.key);
  const joined = keys.join(' ');
  // Solo vale si empieza y acaba en límite de palabra.
  const bounded = new RegExp(`(?<=^| )(?:${pattern.source})(?:(?<= )|(?= |$))`, 'd');
  const match = bounded.exec(joined);
  if (!match?.indices) return null;
  const tokenAt = (offset: number): number => joined.slice(0, offset).split(' ').length - 1;
  const [start, rawEnd] = match.indices[0] ?? [0, 0];
  // Los patrones que acaban en espacio («tengo el ») no se llevan el token siguiente.
  const end = joined[rawEnd - 1] === ' ' ? rawEnd - 1 : rawEnd;
  if (end <= start) return null;
  const first = tokenAt(start);
  const last = tokenAt(end - 1);
  const groups = match.indices
    .slice(1)
    .filter((range): range is [number, number] => range !== undefined && range[1] > range[0])
    .map(([from, to]) => tokens.slice(tokenAt(from), tokenAt(to - 1) + 1));
  tokens.splice(first, last - first + 1);
  return groups;
}

const words = (tokens: readonly Token[]): string => tokens.map((token) => token.text).join(' ');

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return (space > 0 ? cut.slice(0, space) : cut).trim();
}

function takePlatform(tokens: Token[]): string | null {
  for (const [slug, names] of SPOKEN_PLATFORMS) {
    const found = take(
      tokens,
      new RegExp(
        `(?:(?:de|para|en|version|del|que es de) )?(?:(?:la|el|una|un|mi) )?(?:consola )?(?:${alternatives(names)})`,
      ),
    );
    if (found) return slug;
  }
  return null;
}

function takeYear(tokens: Token[]): number | null {
  const found = take(tokens, YEAR_PATTERN);
  const year = found?.[0]?.[0]?.key;
  return year ? Number(year) : null;
}

function takeEdition(tokens: Token[]): string | null {
  for (const pattern of EDITION_PATTERNS) {
    const found = take(tokens, pattern);
    const edition = found?.[0];
    if (edition && edition.length > 0) {
      return truncate(capitalize(words(edition).replace(/^(?:de|del) /i, '')), MAX_EDITION_LENGTH);
    }
  }
  return null;
}

function takeFirst<T>(tokens: Token[], patterns: readonly (readonly [T, RegExp])[]): T | null {
  for (const [value, pattern] of patterns) {
    if (take(tokens, pattern)) return value;
  }
  return null;
}

/** «volumen 2» → «Vol. 2», que es como suele aparecer en los catálogos. */
function tidyTitle(title: string): string {
  return title
    .replace(/\bvolumen\s+(\d+|[IVX]+)\b/giu, 'Vol. $1')
    .replace(/^[\s:.,-]+|[\s:,-]+$/g, '')
    .trim();
}

/**
 * Saca de una transcripción el título del juego y los detalles que se dijeron: plataforma,
 * año, edición, formato y estado. Los detalles se reconocen por frases habituales y se quitan
 * del texto; lo que queda, sin muletillas, es el título.
 */
export function extractVoiceClues(transcript: string): VoiceClues {
  const tokens = tokenize(transcript);
  const completeness = takeFirst(tokens, COMPLETENESS_PATTERNS);
  const edition = takeEdition(tokens);
  const format =
    takeFirst(tokens, FORMAT_PATTERNS) ?? (completeness === 'sealed' ? 'physical' : null);
  const platformSlug = takePlatform(tokens);
  const releaseYear = takeYear(tokens);

  take(tokens, LEADING_FILLER);
  take(tokens, TRAILING_FILLER);
  const title = truncate(tidyTitle(words(tokens)), MAX_TITLE_LENGTH);
  const letters = (title.match(/\p{L}|\p{N}/gu) ?? []).length;

  return {
    title: letters >= MIN_TITLE_LETTERS ? title : null,
    platformSlug,
    releaseYear,
    edition,
    format,
    completeness,
  };
}

/** Lo dicho que ayuda a elegir entre varios candidatos con el mismo título. */
export interface VoicePreferences {
  readonly releaseYear: number | null;
  readonly platformId: string | null;
  readonly edition: string | null;
}

interface RankableGame {
  readonly title: string;
  readonly releaseYear: number | null;
  readonly platformIds: readonly string[];
}

/** Palabras de la edición que pueden aparecer en el título del proveedor («Collector's»). */
function editionWords(edition: string | null): string[] {
  if (!edition) return [];
  return edition
    .split(/\s+/)
    .map(comparable)
    .filter((word) => word.length >= 3 && !['edition', 'edicion', 'the', 'del'].includes(word));
}

/**
 * Ordena los candidatos para que salgan primero los que encajan con lo dicho: el año (exacto
 * vale más que uno de diferencia, por los lanzamientos regionales), la plataforma y la
 * edición en el título. No quita ninguno: si nada encaja, se quedan en el orden del buscador.
 */
export function rankByVoice<T extends RankableGame>(
  games: readonly T[],
  preferences: VoicePreferences,
): T[] {
  const edition = editionWords(preferences.edition);
  const score = (game: T): number => {
    let points = 0;
    if (preferences.releaseYear !== null && game.releaseYear !== null) {
      const distance = Math.abs(game.releaseYear - preferences.releaseYear);
      if (distance === 0) points += 4;
      else if (distance === 1) points += 2;
    }
    if (preferences.platformId && game.platformIds.includes(preferences.platformId)) points += 2;
    const title = ` ${game.title.split(/\s+/).map(comparable).join(' ')} `;
    if (edition.some((word) => title.includes(` ${word} `))) points += 1;
    return points;
  };
  return games
    .map((game, index) => ({ game, index, points: score(game) }))
    .sort((a, b) => b.points - a.points || a.index - b.index)
    .map(({ game }) => game);
}

/**
 * Palabras que se le dan al transcriptor como pista: así escribe «PS5» o «precintado» como los
 * reconocen las reglas de arriba, y no «pese 5» o «precintao».
 */
export const VOICE_VOCABULARY: readonly string[] = [
  'PlayStation 5',
  'PS5',
  'PS4',
  'PS2',
  'Nintendo Switch',
  'Switch 2',
  'Xbox Series X',
  'Xbox 360',
  'Game Boy Advance',
  'Mega Drive',
  'Dreamcast',
  'precintado',
  'edición coleccionista',
  'edición limitada',
  'Game of the Year',
  'en físico',
  'en digital',
  'completo con caja y manual',
];
