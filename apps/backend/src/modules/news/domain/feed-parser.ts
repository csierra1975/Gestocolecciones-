import { XMLParser } from 'fast-xml-parser';
import { SyntaxValidator } from 'fast-xml-validator';
import { FeedError } from './feed-errors.js';
import { safeLink } from './feed-url.js';

export const NEWS_TITLE_MAX_LENGTH = 200;
/** Extracto muy breve, no el artículo (ADR 088). */
export const NEWS_SUMMARY_MAX_LENGTH = 150;
export const NEWS_AUTHOR_MAX_LENGTH = 80;
export const MAX_ENTRIES_PER_FETCH = 50;

export interface FeedEntry {
  /** Identificador estable de la noticia dentro de la fuente. */
  readonly guid: string;
  readonly title: string;
  readonly summary: string | null;
  readonly url: string;
  readonly author: string | null;
  readonly publishedAt: Date | null;
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

const decodeEntities = (text: string): string =>
  text.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]{2,6});/gi, (whole, body: string) => {
    if (body.startsWith('#')) {
      const code =
        body[1]?.toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : Number(body.slice(1));
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : ' ';
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });

/**
 * Convierte HTML o texto de un feed en texto plano: quita etiquetas (y el contenido de script y
 * style), decodifica entidades, descarta caracteres de control y recorta. Lo que sale nunca se
 * interpreta como HTML; el frontend lo pinta como texto.
 */
export function toPlainText(raw: string, maxLength: number): string {
  const noBlocks = raw.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  const noTags = noBlocks.replace(/<[^>]*>/g, ' ');
  let text = '';
  for (const char of decodeEntities(noTags)) {
    const code = char.charCodeAt(0);
    text += code < 32 || code === 127 ? ' ' : char;
  }
  const collapsed = text.replace(/\s+/g, ' ').trim();
  return collapsed.length > maxLength
    ? `${collapsed.slice(0, maxLength - 1).trimEnd()}…`
    : collapsed;
}

type Node = Record<string, unknown>;
const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null;

/** Texto de un nodo: cadena, número o elemento con atributos y `#text`. */
function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return textOf(value[0]);
  if (isNode(value)) return textOf(value['#text']);
  return '';
}

/** Enlace de una entrada: RSS lo trae como texto; Atom como `href`, mejor el de `rel=alternate`. */
function linkOf(value: unknown): string | null {
  const candidates = Array.isArray(value) ? value : [value];
  let fallback: string | null = null;
  for (const candidate of candidates) {
    if (isNode(candidate)) {
      const href = safeLink(textOf(candidate['@_href']));
      const rel = textOf(candidate['@_rel']);
      if (href && (rel === '' || rel === 'alternate')) return href;
      fallback ??= href;
    } else {
      const link = safeLink(textOf(candidate));
      if (link) return link;
    }
  }
  return fallback;
}

/**
 * Autor de la entrada: `dc:creator` o el `name` de Atom. El `author` de RSS es un email con el
 * nombre entre paréntesis: se guarda solo el nombre, nunca la dirección.
 */
function authorOf(item: Node): string | null {
  const author = item['author'];
  const raw = textOf(item['creator']) || textOf(isNode(author) ? author['name'] : author);
  const name = raw.includes('@') ? (/\(([^)]+)\)/.exec(raw)?.[1] ?? '') : raw;
  return toPlainText(name, NEWS_AUTHOR_MAX_LENGTH) || null;
}

function dateOf(value: unknown, now: Date): Date | null {
  const raw = textOf(value).trim();
  if (raw === '') return null;
  const time = Date.parse(raw);
  if (Number.isNaN(time)) return null;
  // Una fecha en el futuro no sirve para ordenar: se recorta a ahora.
  return new Date(Math.min(time, now.getTime()));
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  processEntities: true,
  removeNSPrefix: true,
  isArray: (name) => name === 'item' || name === 'entry' || name === 'link',
});

/**
 * Lee un feed RSS 2.0 o Atom. Rechaza cualquier documento con DOCTYPE o ENTITY (XXE y
 * expansión de entidades) antes de analizarlo. Devuelve como mucho 50 entradas, las que tengan
 * título y enlace válidos.
 */
export function parseFeed(xml: string, now: Date): FeedEntry[] {
  // En XML, `<!DOCTYPE` y `<!ENTITY` van sin espacios: basta buscar el texto exacto.
  const lowered = xml.toLowerCase();
  if (lowered.includes('<!doctype') || lowered.includes('<!entity')) {
    throw new FeedError('feed_forbidden_dtd');
  }
  let document: unknown;
  try {
    SyntaxValidator.validate(xml);
    document = parser.parse(xml);
  } catch {
    throw new FeedError('feed_invalid_xml');
  }
  if (!isNode(document)) throw new FeedError('feed_invalid_xml');

  let raw: unknown[];
  const rss = document['rss'];
  const feed = document['feed'];
  if (isNode(rss) && isNode(rss['channel'])) {
    raw = Array.isArray(rss['channel']['item']) ? rss['channel']['item'] : [];
  } else if (isNode(feed)) {
    raw = Array.isArray(feed['entry']) ? feed['entry'] : [];
  } else {
    throw new FeedError('feed_unsupported_format');
  }

  const entries: FeedEntry[] = [];
  for (const item of raw) {
    if (!isNode(item)) continue;
    const title = toPlainText(textOf(item['title']), NEWS_TITLE_MAX_LENGTH);
    const url = linkOf(item['link']);
    if (title === '' || !url) continue;
    const summaryRaw = textOf(item['description'] ?? item['summary'] ?? item['content']);
    const summary = toPlainText(summaryRaw, NEWS_SUMMARY_MAX_LENGTH);
    const guid = (textOf(item['guid']) || textOf(item['id']) || url).trim().slice(0, 500);
    entries.push({
      guid,
      title,
      summary: summary === '' ? null : summary,
      url,
      author: authorOf(item),
      publishedAt: dateOf(
        item['pubDate'] ?? item['published'] ?? item['updated'] ?? item['date'],
        now,
      ),
    });
  }
  return entries
    .sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0))
    .slice(0, MAX_ENTRIES_PER_FETCH);
}
