import { describe, expect, it } from 'vitest';
import { FeedError } from './feed-errors.js';
import { MAX_ENTRIES_PER_FETCH, parseFeed, toPlainText } from './feed-parser.js';

const NOW = new Date('2026-06-01T12:00:00.000Z');

const rss = (items: string) =>
  `<?xml version="1.0"?><rss version="2.0"><channel><title>Prensa</title>${items}</channel></rss>`;

describe('toPlainText', () => {
  it('quita etiquetas, scripts y estilos, y decodifica entidades', () => {
    const html =
      '<p>Hola <b>mundo</b> &amp; &lt;todos&gt;</p><script>alert(1)</script><style>p{}</style>&#169;&nbsp;fin';
    expect(toPlainText(html, 200)).toBe('Hola mundo & <todos> © fin');
  });

  it('cambia los caracteres de control por espacios y junta los espacios', () => {
    expect(toPlainText('a\u0000b\u0007c \n\t d', 50)).toBe('a b c d');
  });

  it('descarta referencias numéricas inválidas', () => {
    expect(toPlainText('x&#0;y&#xD800;z&#9999999;', 50)).toBe('x y z');
  });

  it('recorta con puntos suspensivos', () => {
    expect(toPlainText('abcdefghij', 5)).toBe('abcd…');
  });
});

describe('parseFeed', () => {
  it('lee un RSS 2.0', () => {
    const entries = parseFeed(
      rss(`<item>
        <title>Nuevo <![CDATA[<b>Zelda</b>]]></title>
        <link>https://example.com/zelda</link>
        <description><![CDATA[<p>Resumen <a href="https://x.test">largo</a></p>]]></description>
        <guid isPermaLink="false">abc-1</guid>
        <pubDate>Mon, 01 Jun 2026 08:00:00 GMT</pubDate>
      </item>`),
      NOW,
    );
    expect(entries).toEqual([
      {
        guid: 'abc-1',
        title: 'Nuevo Zelda',
        summary: 'Resumen largo',
        url: 'https://example.com/zelda',
        author: null,
        publishedAt: new Date('2026-06-01T08:00:00.000Z'),
      },
    ]);
  });

  it('lee un Atom con varios enlaces y prefiere el alternate', () => {
    const entries = parseFeed(
      `<feed xmlns="http://www.w3.org/2005/Atom"><entry>
        <id>tag:example.com,2026:1</id>
        <title type="html">Retro &amp;amp; más</title>
        <link rel="self" href="https://example.com/self"/>
        <link rel="alternate" href="https://example.com/post"/>
        <summary>Texto</summary>
        <updated>2026-05-31T10:00:00Z</updated>
      </entry></feed>`,
      NOW,
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      guid: 'tag:example.com,2026:1',
      title: 'Retro & más',
      url: 'https://example.com/post',
      summary: 'Texto',
      publishedAt: new Date('2026-05-31T10:00:00.000Z'),
    });
  });

  it('usa el enlace como guid si falta, y publishedAt nulo si no hay fecha válida', () => {
    const [entry] = parseFeed(
      rss('<item><title>A</title><link>https://example.com/a</link><pubDate>ayer</pubDate></item>'),
      NOW,
    );
    expect(entry).toMatchObject({ guid: 'https://example.com/a', publishedAt: null });
  });

  it('guarda quién firma, sin la dirección de correo', () => {
    const item = (extra: string) =>
      `<item><title>A</title><link>https://example.com/a</link>${extra}</item>`;
    const authorOf = (extra: string) => parseFeed(rss(item(extra)), NOW)[0]?.author;
    expect(authorOf('<dc:creator>Ana Pérez</dc:creator>')).toBe('Ana Pérez');
    expect(authorOf('<author>ana@example.com (Ana Pérez)</author>')).toBe('Ana Pérez');
    expect(authorOf('<author>ana@example.com</author>')).toBeNull();
  });

  it('recorta las fechas futuras a ahora', () => {
    const [entry] = parseFeed(
      rss(
        '<item><title>A</title><link>https://example.com/a</link><pubDate>Fri, 01 Jan 2100 00:00:00 GMT</pubDate></item>',
      ),
      NOW,
    );
    expect(entry?.publishedAt).toEqual(NOW);
  });

  it('descarta entradas sin título o con enlaces peligrosos', () => {
    const entries = parseFeed(
      rss(`
        <item><title>Sin enlace</title></item>
        <item><title></title><link>https://example.com/b</link></item>
        <item><title>Script</title><link>javascript:alert(1)</link></item>
        <item><title>Bien</title><link>https://example.com/ok</link></item>`),
      NOW,
    );
    expect(entries.map((e) => e.title)).toEqual(['Bien']);
  });

  it('devuelve como mucho 50 entradas, las más recientes', () => {
    const items = Array.from(
      { length: 80 },
      (_, i) =>
        `<item><title>N${i}</title><link>https://example.com/${i}</link><pubDate>${new Date(Date.UTC(2026, 0, 1, 0, i)).toUTCString()}</pubDate></item>`,
    ).join('');
    const entries = parseFeed(rss(items), NOW);
    expect(entries).toHaveLength(MAX_ENTRIES_PER_FETCH);
    expect(entries[0]?.title).toBe('N79');
  });

  it('rechaza documentos con DOCTYPE o ENTITY (XXE, billion laughs)', () => {
    const xxe = `<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><rss><channel><item><title>&x;</title><link>https://e.com/a</link></item></channel></rss>`;
    expect(() => parseFeed(xxe, NOW)).toThrow(new FeedError('feed_forbidden_dtd'));
    expect(() => parseFeed('<!entity a "b"><rss/>', NOW)).toThrow(FeedError);
  });

  it('rechaza XML mal formado y formatos no soportados', () => {
    expect(() => parseFeed('<rss><channel><item></rss>', NOW)).toThrow(
      new FeedError('feed_invalid_xml'),
    );
    expect(() => parseFeed('<html><body/></html>', NOW)).toThrow(
      new FeedError('feed_unsupported_format'),
    );
    expect(() => parseFeed('nada', NOW)).toThrow(FeedError);
  });
});
