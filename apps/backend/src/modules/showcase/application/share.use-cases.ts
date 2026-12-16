import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { GetSharedItem } from '../../collections/index.js';
import { clip, toneFor, type ShareCard } from '../domain/share-card.js';
import type { GetPublicCollection } from './showcase.use-cases.js';

/** Tarjeta PNG para redes; el adaptador decide cómo se dibuja y si la guarda en caché. */
export interface ShareCardRenderer {
  render(card: ShareCard, lang: ShareLang): Promise<Uint8Array>;
}

/** Idioma de los rótulos de la tarjeta y la página (el de quien comparte). */
export const SHARE_LANGS = ['es', 'en'] as const;
export type ShareLang = (typeof SHARE_LANGS)[number];

export const SHARE_CARD_RENDERER = Symbol('ShareCardRenderer');

/** Lo que necesita la página para redes: la tarjeta y sus textos. */
export interface SharePreview {
  readonly card: ShareCard;
  readonly title: string;
  readonly description: string;
  /** Solo las colecciones públicas se dejan indexar; las de enlace, no. */
  readonly indexable: boolean;
}

export const SHARE_DESCRIPTION_MAX = 200;

/**
 * Vista previa de una colección o un ítem compartidos (ADR 061). Lee lo mismo que las vistas
 * públicas: lo privado y lo oculto responden 404, igual que lo que no existe.
 */
export class GetSharePreview {
  constructor(
    private readonly collections: GetPublicCollection,
    private readonly items: GetSharedItem,
  ) {}

  async execute(query: {
    collectionId: string;
    itemId?: string;
  }): Promise<Result<SharePreview, NotFoundError>> {
    const found = await this.collections.execute({ collectionId: query.collectionId });
    if (!found.ok) return err(found.error);
    const { collection, itemCount } = found.value.shared;
    const profile = found.value.owner?.toProps() ?? null;
    const owner = profile ? (profile.displayName ?? `@${profile.handle}`) : null;
    const indexable = collection.visibility === 'public';
    const tone = toneFor(collection.id);

    if (!query.itemId) {
      const description = collection.description ? clip(collection.description, 140) : null;
      return ok({
        card: {
          kind: 'collection',
          title: collection.name,
          subtitle: description,
          owner,
          itemCount,
          tone,
        },
        title: collection.name,
        description: clip(collection.description ?? collection.name, SHARE_DESCRIPTION_MAX),
        indexable,
      });
    }

    const item = await this.items.execute({
      collectionId: query.collectionId,
      itemId: query.itemId,
    });
    if (!item.ok) return err(item.error);
    const { title, description } = item.value;
    return ok({
      card: { kind: 'item', title, subtitle: collection.name, owner, itemCount: null, tone },
      title,
      description: clip(description ?? collection.name, SHARE_DESCRIPTION_MAX),
      indexable,
    });
  }
}

/** Dibuja la tarjeta de lo compartido. */
export class RenderShareCard {
  constructor(
    private readonly previews: GetSharePreview,
    private readonly renderer: ShareCardRenderer,
  ) {}

  async execute(query: {
    collectionId: string;
    itemId?: string;
    lang: ShareLang;
  }): Promise<Result<Uint8Array, NotFoundError>> {
    const preview = await this.previews.execute({
      collectionId: query.collectionId,
      ...(query.itemId ? { itemId: query.itemId } : {}),
    });
    if (!preview.ok) return preview;
    return ok(await this.renderer.render(preview.value.card, query.lang));
  }
}
