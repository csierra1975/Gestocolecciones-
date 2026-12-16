import { createHash } from 'node:crypto';
import type { ShareCardRenderer, ShareLang } from '../application/share.use-cases.js';
import type { ShareCard } from '../domain/share-card.js';

/**
 * Decorador con caché en memoria de las últimas tarjetas (ADR 061). La clave es el contenido
 * de la tarjeta: si cambia el nombre o el número de ítems, se dibuja otra; si no, se reutiliza.
 */
export class CachingShareCardRenderer implements ShareCardRenderer {
  private readonly cache = new Map<string, Uint8Array>();

  constructor(
    private readonly inner: ShareCardRenderer,
    private readonly capacity = 500,
  ) {}

  async render(card: ShareCard, lang: ShareLang): Promise<Uint8Array> {
    const key = createHash('sha256')
      .update(
        JSON.stringify([
          lang,
          card.kind,
          card.title,
          card.subtitle,
          card.owner,
          card.itemCount,
          card.tone,
        ]),
      )
      .digest('hex');
    const hit = this.cache.get(key);
    if (hit) {
      // Lo usado pasa al final: se descarta primero lo que lleva más tiempo sin pedirse.
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    const png = await this.inner.render(card, lang);
    this.cache.set(key, png);
    if (this.cache.size > this.capacity) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    return png;
  }
}
