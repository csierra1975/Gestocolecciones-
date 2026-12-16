import type { ShareCardRenderer, ShareLang } from '../application/share.use-cases.js';
import type { ShareCard } from '../domain/share-card.js';

/** PNG de 1×1 transparente: la cabecera basta para los tests. */
const TINY_PNG = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    'base64',
  ),
);

/** Renderer de tarjetas para tests: guarda lo que se le pide y devuelve un PNG mínimo. */
export class FakeShareCardRenderer implements ShareCardRenderer {
  readonly rendered: { card: ShareCard; lang: ShareLang }[] = [];

  render(card: ShareCard, lang: ShareLang): Promise<Uint8Array> {
    this.rendered.push({ card, lang });
    return Promise.resolve(TINY_PNG);
  }
}
