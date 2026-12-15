export const MESSAGE_MAX_LENGTH = 2000;

const INVISIBLE = new RegExp(
  // eslint-disable-next-line no-control-regex
  '[\\u0000-\\u0009\\u000B-\\u001F\\u007F\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u2069\\uFEFF]',
  'g',
);

/**
 * Sanea un mensaje privado (ADR 042): es texto plano, así que se quitan el HTML, los
 * controles y los caracteres invisibles, y se compactan los saltos de línea. El cliente lo
 * pinta como texto y solo reconoce enlaces `http(s)`, que marca como externos.
 */
export function sanitizeMessageBody(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(INVISIBLE, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Enlaces `http(s)` del texto. */
export function countLinks(body: string): number {
  return body.match(/https?:\/\/\S+/gi)?.length ?? 0;
}
