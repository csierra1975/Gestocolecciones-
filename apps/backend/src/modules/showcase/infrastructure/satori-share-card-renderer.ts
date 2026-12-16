import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import satori from 'satori';
import sharp from 'sharp';
import type { ShareCardRenderer, ShareLang } from '../application/share.use-cases.js';
import { clip, type ShareCard, type ShareTone } from '../domain/share-card.js';

/** Tamaño recomendado para Open Graph y tarjetas grandes de X. */
export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

const INK = '#1f1633';
const PAPER = '#fffaf2';
const MUTED = '#4b4163';
const TONES: Readonly<Record<ShareTone, string>> = {
  grape: '#b69aff',
  mint: '#4cdfa4',
  coral: '#ff8a6b',
  sky: '#5cc8ff',
  sun: '#ffcd3c',
  bubblegum: '#ff86c3',
};

const LABELS: Readonly<
  Record<ShareLang, { collection: string; item: string; items: (n: number) => string; by: string }>
> = {
  es: {
    collection: 'Colección',
    item: 'Ítem',
    items: (n) => (n === 1 ? '1 ítem' : `${n.toLocaleString('es')} ítems`),
    by: 'de',
  },
  en: {
    collection: 'Collection',
    item: 'Item',
    items: (n) => (n === 1 ? '1 item' : `${n.toLocaleString('en')} items`),
    by: 'by',
  },
};

const require = createRequire(import.meta.url);
const font = (path: string): Buffer => readFileSync(require.resolve(path));

/** Nodo para Satori sin React: un objeto con tipo, estilos e hijos. */
interface Node {
  readonly type: string;
  readonly props: { readonly style?: Record<string, unknown>; readonly children?: unknown };
}
const el = (type: string, style: Record<string, unknown>, children?: unknown): Node => ({
  type,
  props: { style, ...(children === undefined ? {} : { children }) },
});

/**
 * Dibuja la tarjeta con Satori (de un árbol de estilos a SVG con el texto convertido en
 * trazos) y la pasa a PNG con sharp, que ya usa media (ADR 061). Las fuentes van en el
 * paquete: no depende de las del sistema.
 */
export class SatoriShareCardRenderer implements ShareCardRenderer {
  private readonly fonts = [
    {
      name: 'Bricolage Grotesque',
      data: font('@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff'),
      weight: 800 as const,
      style: 'normal' as const,
    },
    {
      name: 'Nunito',
      data: font('@fontsource/nunito/files/nunito-latin-700-normal.woff'),
      weight: 700 as const,
      style: 'normal' as const,
    },
    {
      name: 'Nunito',
      data: font('@fontsource/nunito/files/nunito-latin-800-normal.woff'),
      weight: 800 as const,
      style: 'normal' as const,
    },
  ];

  async render(card: ShareCard, lang: ShareLang): Promise<Uint8Array> {
    const svg = await satori(this.tree(card, lang) as Parameters<typeof satori>[0], {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      fonts: this.fonts,
    });
    return sharp(Buffer.from(svg)).png().toBuffer();
  }

  private tree(card: ShareCard, lang: ShareLang): Node {
    const labels = LABELS[lang];
    const tone = TONES[card.tone];
    const title = clip(card.title, 70);
    const footer: string[] = [];
    if (card.owner) footer.push(`${labels.by} ${clip(card.owner, 40)}`);
    if (card.itemCount !== null) footer.push(labels.items(card.itemCount));

    return el(
      'div',
      {
        display: 'flex',
        width: '100%',
        height: '100%',
        padding: 48,
        backgroundColor: tone,
        fontFamily: 'Nunito',
        color: INK,
      },
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          flexGrow: 1,
          padding: 56,
          backgroundColor: PAPER,
          border: `4px solid ${INK}`,
          borderRadius: 32,
          boxShadow: `12px 12px 0 ${INK}`,
        },
        [
          el('div', { display: 'flex', flexDirection: 'column', gap: 20 }, [
            el(
              'div',
              {
                display: 'flex',
                alignSelf: 'flex-start',
                padding: '6px 22px',
                backgroundColor: tone,
                border: `3px solid ${INK}`,
                borderRadius: 999,
                fontSize: 28,
                fontWeight: 800,
              },
              card.kind === 'collection' ? labels.collection : labels.item,
            ),
            el(
              'div',
              {
                display: 'flex',
                fontFamily: 'Bricolage Grotesque',
                fontWeight: 800,
                fontSize: title.length > 36 ? 60 : 76,
                lineHeight: 1.05,
                letterSpacing: '-0.02em',
              },
              title,
            ),
            ...(card.subtitle
              ? [
                  el(
                    'div',
                    { display: 'flex', fontSize: 34, fontWeight: 700, color: MUTED },
                    clip(card.subtitle, card.kind === 'item' ? 60 : 110),
                  ),
                ]
              : []),
          ]),
          el(
            'div',
            {
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              fontSize: 30,
              fontWeight: 800,
            },
            [
              el('div', { display: 'flex', color: MUTED }, footer.join(' · ')),
              el(
                'div',
                { display: 'flex', fontFamily: 'Bricolage Grotesque', fontSize: 34 },
                'Gestocolecciones',
              ),
            ],
          ),
        ],
      ),
    );
  }
}
