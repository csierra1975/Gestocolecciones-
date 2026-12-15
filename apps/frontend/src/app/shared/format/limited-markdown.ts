/** Un trozo de línea ya interpretado. El cliente nunca pinta HTML: monta estos trozos. */
export type InlineSegment =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'bold' | 'italic' | 'code'; readonly text: string }
  | { readonly type: 'link'; readonly text: string; readonly url: string };

const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`|\[(.+?)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g;

function isHttpUrl(candidate: string): boolean {
  try {
    const { protocol } = new URL(candidate);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function inline(line: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let last = 0;
  for (const match of line.matchAll(INLINE)) {
    const whole = match[0];
    const [bold, italic, code, label, url] = match.slice(1) as (string | undefined)[];
    if (match.index > last) {
      segments.push({ type: 'text', text: line.slice(last, match.index) });
    }
    if (bold !== undefined) segments.push({ type: 'bold', text: bold });
    else if (italic !== undefined) segments.push({ type: 'italic', text: italic });
    else if (code !== undefined) segments.push({ type: 'code', text: code });
    else if (label !== undefined && url !== undefined && isHttpUrl(url)) {
      segments.push({ type: 'link', text: label, url });
    } else {
      segments.push({ type: 'text', text: whole });
    }
    last = match.index + whole.length;
  }
  if (last < line.length) {
    segments.push({ type: 'text', text: line.slice(last) });
  }
  return segments;
}

/**
 * Interpreta el Markdown limitado de un comentario (el que deja el servidor): párrafos
 * separados por línea en blanco, saltos de línea, negrita, cursiva, código y enlaces http(s).
 */
export function parseLimitedMarkdown(body: string): InlineSegment[][][] {
  return body
    .split(/\n{2,}/)
    .filter((paragraph) => paragraph.trim().length > 0)
    .map((paragraph) => paragraph.split('\n').map(inline));
}
