/** Una línea de texto leída en la foto de una portada. */
export interface RecognizedLine {
  readonly text: string;
  /** Confianza del reconocimiento, de 0 a 100. */
  readonly confidence: number;
  /** Alto de la línea en píxeles: en una portada, el título suele ser el texto más grande. */
  readonly height: number;
  /** Posición vertical (píxeles desde arriba), para respetar el orden de lectura. */
  readonly top: number;
}

/** Pistas sacadas de una portada: títulos candidatos (del más probable al menos) y plataforma. */
export interface CoverClues {
  readonly titles: readonly string[];
  /** Slug de la plataforma del catálogo (`ps2`, `switch`...) si se reconoce en la caja. */
  readonly platformSlug: string | null;
}

export const COVER_MAX_TITLES = 3;
/** Por debajo de esta confianza, Tesseract suele haber leído ruido (texturas, dibujos). */
const MIN_CONFIDENCE = 55;
const MIN_TITLE_LETTERS = 3;
const MAX_TITLE_LENGTH = 100;
/** Líneas que, por tamaño, forman parte del título junto a la más grande. */
const TITLE_HEIGHT_RATIO = 0.6;
const MAX_TITLE_LINES = 3;

/**
 * Textos de la caja que identifican la plataforma, por slug del catálogo. Van de más
 * específico a menos («nintendo switch 2» antes que «nintendo switch»).
 */
const PLATFORM_MARKS: readonly (readonly [string, readonly string[]])[] = [
  ['switch-2', ['nintendo switch 2', 'switch 2']],
  ['switch', ['nintendo switch']],
  ['ps-vita', ['playstation vita', 'ps vita', 'psvita']],
  ['psp', ['playstation portable', 'psp']],
  ['ps5', ['playstation 5', 'playstation5', 'ps5']],
  ['ps4', ['playstation 4', 'playstation4', 'ps4']],
  ['ps3', ['playstation 3', 'playstation3', 'ps3']],
  ['ps2', ['playstation 2', 'playstation2', 'ps2']],
  ['xbox-series', ['xbox series x', 'xbox series s', 'xbox series']],
  ['xbox-one', ['xbox one']],
  ['xbox-360', ['xbox 360']],
  ['3ds', ['nintendo 3ds', '3ds']],
  ['nds', ['nintendo ds']],
  ['gba', ['game boy advance', 'gameboy advance']],
  ['gbc', ['game boy color', 'gameboy color']],
  ['gb', ['game boy', 'gameboy']],
  ['wii-u', ['wii u']],
  ['wii', ['wii']],
  ['gamecube', ['gamecube', 'nintendo gamecube']],
  ['n64', ['nintendo 64']],
  ['mega-drive', ['mega drive', 'megadrive', 'sega genesis']],
  ['master-system', ['master system']],
  ['dreamcast', ['dreamcast']],
  ['game-gear', ['game gear']],
  ['steam-deck', ['steam deck']],
];

/** Palabras de la caja que no son del título: marcas, clasificación por edades, avisos. */
const NOISE_WORDS = new Set([
  'nintendo',
  'playstation',
  'sony',
  'xbox',
  'microsoft',
  'sega',
  'pegi',
  'esrb',
  'usk',
  'cero',
  'rated',
  'rating',
  'pending',
  'everyone',
  'teen',
  'mature',
  'only',
  'on',
  'exclusive',
  'exclusivo',
  'game',
  'games',
  'disc',
  'dvd',
  'rom',
  'cd',
  'www',
  'com',
  'tm',
]);

/** Minúsculas, sin tildes y solo letras, números y espacios: para comparar. */
function comparable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Deja letras, números y la puntuación que aparece en títulos; colapsa los espacios. */
function cleanLine(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\s:'’&!?.,-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:.,!?-]+|[\s:.,-]+$/g, '')
    .trim();
}

const letterCount = (text: string): number => (text.match(/\p{L}/gu) ?? []).length;

/** Quita de una línea las marcas de plataforma y las palabras de ruido. */
function withoutNoise(line: string): string {
  let text = ` ${comparable(line)} `;
  for (const [, marks] of PLATFORM_MARKS) {
    for (const mark of marks) text = text.split(` ${mark} `).join(' ');
  }
  return text
    .split(' ')
    .filter((word) => word !== '' && !NOISE_WORDS.has(word) && !/^\d{1,2}$/.test(word))
    .join(' ');
}

function detectPlatform(lines: readonly string[]): string | null {
  const all = lines.map((line) => ` ${comparable(line)} `);
  for (const [slug, marks] of PLATFORM_MARKS) {
    if (marks.some((mark) => all.some((line) => line.includes(` ${mark} `)))) return slug;
  }
  return null;
}

/** Corta en el último espacio antes del máximo para no dejar palabras a medias. */
function truncate(text: string): string {
  if (text.length <= MAX_TITLE_LENGTH) return text;
  const cut = text.slice(0, MAX_TITLE_LENGTH);
  const space = cut.lastIndexOf(' ');
  return (space > 0 ? cut.slice(0, space) : cut).trim();
}

/**
 * Saca de las líneas leídas en una portada los títulos candidatos y la plataforma. El título
 * suele ser el texto más grande: el primer candidato une las líneas grandes en orden de
 * lectura (títulos a dos líneas), y los siguientes son las líneas más grandes por separado.
 * Lo que no parece texto (poca confianza, pocas letras) y las marcas de la caja se descartan.
 */
export function extractCoverClues(lines: readonly RecognizedLine[]): CoverClues {
  const readable = lines
    .filter((line) => line.confidence >= MIN_CONFIDENCE)
    .map((line) => ({ ...line, text: cleanLine(line.text) }))
    .filter((line) => letterCount(line.text) >= 2);
  const platformSlug = detectPlatform(readable.map((line) => line.text));

  const fragments = readable.filter(
    (line) => letterCount(withoutNoise(line.text)) >= MIN_TITLE_LETTERS,
  );
  if (fragments.length === 0) return { titles: [], platformSlug };

  const bySize = [...fragments].sort((a, b) => b.height - a.height || a.top - b.top);
  const tallest = bySize[0]?.height ?? 0;
  const titleLines = bySize
    .filter((line) => line.height >= tallest * TITLE_HEIGHT_RATIO)
    .slice(0, MAX_TITLE_LINES)
    .sort((a, b) => a.top - b.top);

  const candidates = [
    titleLines.map((line) => line.text).join(' '),
    ...bySize.slice(0, COVER_MAX_TITLES).map((line) => line.text),
  ];
  const titles: string[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    const title = truncate(candidate);
    const key = comparable(title);
    if (letterCount(title) < MIN_TITLE_LETTERS || seen.has(key)) continue;
    seen.add(key);
    titles.push(title);
    if (titles.length === COVER_MAX_TITLES) break;
  }
  return { titles, platformSlug };
}
