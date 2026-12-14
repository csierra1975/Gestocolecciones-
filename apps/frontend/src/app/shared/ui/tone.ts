/** Tonos de color del sistema visual (DESIGN.md); cada uno es una clase `tone--<nombre>`. */
export const TONES = ['grape', 'mint', 'coral', 'sky', 'sun', 'bubblegum'] as const;
export type Tone = (typeof TONES)[number];

/**
 * Tono estable para un identificador: la misma colección tiene siempre el mismo color, sin
 * guardarlo en ningún sitio.
 */
export function toneFor(id: string): Tone {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length] ?? 'grape';
}

/** Clases CSS de un tono, para `[class]` o `[ngClass]`. */
export const toneClass = (tone: Tone): string => `tone tone--${tone}`;
