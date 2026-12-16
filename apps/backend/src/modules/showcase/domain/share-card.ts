/** Tonos del sistema visual (DESIGN.md), los mismos que usa la web para cada colección. */
export const SHARE_TONES = ['grape', 'mint', 'coral', 'sky', 'sun', 'bubblegum'] as const;
export type ShareTone = (typeof SHARE_TONES)[number];

/**
 * Lo que enseña una tarjeta para redes (ADR 061). Solo datos que ya son públicos en la vista
 * compartida: nombre, autor con su perfil público y número de ítems visibles.
 */
export interface ShareCard {
  readonly kind: 'collection' | 'item';
  readonly title: string;
  /** Para un ítem, la colección a la que pertenece; para una colección, su descripción. */
  readonly subtitle: string | null;
  /** Nombre visible o @usuario del perfil público; null si no tiene perfil. */
  readonly owner: string | null;
  /** Ítems visibles de la colección; null en la tarjeta de un ítem. */
  readonly itemCount: number | null;
  readonly tone: ShareTone;
}

/** Tono estable para un identificador, igual que `toneFor` en la web. */
export function toneFor(id: string): ShareTone {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return SHARE_TONES[hash % SHARE_TONES.length] ?? 'grape';
}

/** Recorta un texto a una línea razonable para la tarjeta o la descripción. */
export function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
}
