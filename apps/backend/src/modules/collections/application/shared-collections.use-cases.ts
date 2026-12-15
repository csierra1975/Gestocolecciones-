import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { findKind, type GetCollectionType } from '../../type-system/index.js';
import type { Collection } from '../domain/collection.js';
import {
  and,
  inCollection,
  notHidden,
  type ItemCursor,
  type ItemSort,
} from '../domain/item-specification.js';
import {
  sharedItemView,
  type PublicAttributeKeys,
  type SharedItemView,
} from '../domain/shared-view.js';
import { collectionNotFound, itemNotFound } from './collection-errors.js';
import type { CollectionRepository } from './ports/collection-repository.js';
import type { ItemReader } from './ports/item-reader.js';

/*
 * Lecturas de las vistas públicas (ADR 035). Son las únicas que no filtran por propietario:
 * a cambio, solo ven colecciones compartidas e ítems no ocultos, y devuelven proyecciones
 * (`SharedItemView`) que ya no llevan los datos privados. Una colección privada, oculta o que
 * no existe da el mismo 404.
 */

export interface SharedCollection {
  readonly collection: Collection;
  /** Ítems que se ven (los no ocultos). */
  readonly itemCount: number;
}

export interface SharedItemPage {
  readonly collection: Collection;
  readonly items: readonly SharedItemView[];
  readonly next: ItemCursor | null;
}

/** Colección compartida por enlace o pública. */
export class GetSharedCollection {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly items: ItemReader,
  ) {}

  async execute(query: { collectionId: string }): Promise<Result<SharedCollection, NotFoundError>> {
    const collection = await this.collections.findShared(query.collectionId);
    if (!collection) return err(collectionNotFound());
    const counts = await this.items.countVisible([collection.id]);
    return ok({ collection, itemCount: counts.get(collection.id) ?? 0 });
  }
}

/** Colecciones públicas de una persona (las de enlace no aparecen), para su perfil. */
export class ListPublicCollections {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly items: ItemReader,
  ) {}

  async execute(query: { ownerId: string }): Promise<readonly SharedCollection[]> {
    const found = await this.collections.listPublicByOwner(query.ownerId);
    const counts = await this.items.countVisible(found.map((c) => c.id));
    return found.map((collection) => ({
      collection,
      itemCount: counts.get(collection.id) ?? 0,
    }));
  }
}

/** Página de ítems no ocultos de una colección compartida. */
export class ListSharedItems {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly items: ItemReader,
    private readonly types: GetCollectionType,
  ) {}

  async execute(query: {
    collectionId: string;
    sort: ItemSort;
    limit: number;
    after?: ItemCursor;
  }): Promise<Result<SharedItemPage, NotFoundError>> {
    const collection = await this.collections.findShared(query.collectionId);
    if (!collection) return err(collectionNotFound());
    const page = await this.items.list(and(inCollection(collection.id), notHidden()), {
      sort: query.sort,
      limit: query.limit,
      ...(query.after ? { after: query.after } : {}),
    });
    const keys = publicAttributeKeys(this.types, collection);
    return ok({
      collection,
      items: page.items.map((item) => sharedItemView(item, collection, keys)),
      next: page.next,
    });
  }
}

/** Un ítem no oculto de una colección compartida. */
export class GetSharedItem {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly items: ItemReader,
    private readonly types: GetCollectionType,
  ) {}

  async execute(query: {
    collectionId: string;
    itemId: string;
  }): Promise<Result<SharedItemView, NotFoundError>> {
    const collection = await this.collections.findShared(query.collectionId);
    if (!collection) return err(collectionNotFound());
    const item = await this.items.findVisible(collection.id, query.itemId);
    if (!item) return err(itemNotFound());
    return ok(sharedItemView(item, collection, publicAttributeKeys(this.types, collection)));
  }
}

/**
 * Lista blanca de campos del tipo por clase: los que no son privados. Si el tipo o la clase
 * no se encuentran, no se enseña ningún campo específico.
 */
function publicAttributeKeys(
  types: GetCollectionType,
  collection: Collection,
): PublicAttributeKeys {
  const type = types.execute({ typeId: collection.typeId });
  return (kind) => {
    const definition = type.ok ? findKind(type.value, kind) : undefined;
    return new Set(
      (definition?.fields ?? []).filter((field) => !field.private).map((field) => field.key),
    );
  };
}
