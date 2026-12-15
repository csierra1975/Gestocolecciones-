/** Longitud máxima de un comentario, ya saneado. */
export const COMMENT_MAX_LENGTH = 2000;

/** Controles, ceros de anchura y marcas de dirección de texto: no aportan nada y sirven para engañar. */
const INVISIBLE = new RegExp(
  // eslint-disable-next-line no-control-regex
  '[\\u0000-\\u0009\\u000B-\\u001F\\u007F\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u2069\\uFEFF]',
  'g',
);
const MAX_URL_LENGTH = 500;

function isSafeUrl(candidate: string): boolean {
  if (candidate.length === 0 || candidate.length > MAX_URL_LENGTH) {
    return false;
  }
  try {
    const url = new URL(candidate);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Sanea el Markdown de un comentario (ADR 039). Solo se conservan negrita, cursiva, código en
 * línea, enlaces http(s) y saltos de línea: se quita cualquier HTML, las imágenes se quedan en
 * su texto alternativo y un enlace con otro esquema (`javascript:`, `data:`...) pierde el
 * enlace y deja el texto. El cliente nunca pinta HTML: monta el texto con un intérprete propio.
 */
export function sanitizeCommentBody(raw: string): string {
  const text = raw
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(INVISIBLE, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/!\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, '$1')
    .replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))*)\)/g, (_all, label: string, url: string) =>
      isSafeUrl(url) ? `[${label}](${url})` : label,
    );
  return text
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
