/** Un trozo de texto plano: o texto, o un enlace externo reconocido. */
export type LinkSegment =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'link'; readonly text: string; readonly url: string };

const URL_PATTERN = /https?:\/\/[^\s<>"]+/gi;
/** Puntuación que casi nunca forma parte de la dirección: se queda fuera del enlace. */
const TRAILING = /[.,;:!?)\]}'"]+$/;

function isHttpUrl(candidate: string): boolean {
  try {
    const { protocol } = new URL(candidate);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Divide un texto plano en trozos de texto y enlaces `http(s)`. No interpreta nada más y nunca
 * produce HTML: la plantilla monta los trozos (ADR 042).
 */
export function linkify(text: string): LinkSegment[] {
  const segments: LinkSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const url = match[0].replace(TRAILING, '');
    if (!isHttpUrl(url)) continue;
    if (match.index > last) segments.push({ type: 'text', text: text.slice(last, match.index) });
    segments.push({ type: 'link', text: url, url });
    last = match.index + url.length;
  }
  if (last < text.length) segments.push({ type: 'text', text: text.slice(last) });
  return segments;
}

/** Dominio que se enseña junto al enlace, para que se vea a dónde lleva. */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
