import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { DomainEventPublisher } from '../../../shared-kernel/application/ports/domain-event-publisher.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import {
  ConflictError,
  type NotFoundError,
  type ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { Item } from '../domain/item.js';
import { collectionNotFound, itemNotFound } from './collection-errors.js';
import type { ItemContextResolver } from './item-context-resolver.js';
import type { CollectionRepository } from './ports/collection-repository.js';
import type { ItemRepository } from './ports/item-repository.js';

/** Lo que un intercambio necesita saber de un ítem que se puede ofrecer o pedir. */
export interface TradableItem {
  readonly id: string;
  readonly ownerId: string;
  readonly collectionId: string;
  readonly kind: string;
  /** Tipo de colección: lo que se recibe debe guardarse en una colección del mismo tipo. */
  readonly typeId: string;
  readonly title: string;
  readonly hidden: boolean;
  readonly collectionPublic: boolean;
}

/**
 * Un ítem que se puede intercambiar, prestar o poner en un acuerdo: existe, sigue en propiedad
 * (`owned`) y no lo reserva ningún acuerdo. Quien lo pide decide si además debe ser público.
 */
export class FindTradableItem {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly items: ItemRepository,
  ) {}

  async execute(query: { itemId: string }): Promise<Result<TradableItem, NotFoundError>> {
    const item = await this.items.findById(query.itemId);
    // Lo reservado por un acuerdo abierto no se puede comprometer en otro sitio (ADR 074).
    if (item?.toProps().status !== 'owned' || item.locked) return err(itemNotFound());
    const collection = await this.collections.findOwned(item.collectionId, item.ownerId);
    if (!collection) return err(collectionNotFound());
    const props = item.toProps();
    return ok({
      id: item.id,
      ownerId: item.ownerId,
      collectionId: item.collectionId,
      kind: item.kind,
      typeId: collection.typeId,
      title: props.title,
      hidden: item.hidden,
      collectionPublic: collection.visibility === 'public',
    });
  }
}

/**
 * Copia un ítem a una colección de otra persona al completarse un intercambio (ADR 044). La
 * copia conserva el título, el estado de conservación y el enlace con el catálogo, y empieza
 * limpia en lo privado: sin precio, lugar de compra ni campos personalizados.
 */
export class CopyItemToCollection {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly items: ItemRepository,
    private readonly contexts: ItemContextResolver,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {}

  async execute(command: {
    sourceItemId: string;
    targetUserId: string;
    targetCollectionId: string;
  }): Promise<Result<Item, NotFoundError | ValidationError>> {
    const source = await this.items.findById(command.sourceItemId);
    if (!source) return err(itemNotFound());
    const target = await this.collections.findOwned(
      command.targetCollectionId,
      command.targetUserId,
    );
    if (!target) return err(collectionNotFound());
    const props = source.toProps();
    const resolved = await this.contexts.resolve(target, source.kind, props.attributes, {});
    if (!resolved.ok) return resolved;
    const origin = props.catalogEntryId
      ? { catalogEntryId: props.catalogEntryId, source: props.source }
      : undefined;
    const copy = Item.add({
      id: this.ids.next(),
      collectionId: target.id,
      ownerId: command.targetUserId,
      kind: source.kind,
      details: {
        title: props.title,
        description: props.description,
        quantity: 1,
        condition: props.condition,
        tags: props.tags,
        attributes: resolved.value.attributes,
        customValues: resolved.value.customValues,
      },
      context: resolved.value.context,
      now: this.clock.now(),
      ...(origin ? { origin } : {}),
    });
    if (!copy.ok) return copy;
    await this.items.insert(copy.value);
    await this.events.publish(copy.value.pullEvents());
    return ok(copy.value);
  }
}

/** Marca como entregado (`sold`) el ítem de quien lo da, solo si sigue siendo suyo y en propiedad. */
export class ReleaseTradedItem {
  constructor(
    private readonly items: ItemRepository,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    itemId: string;
    ownerId: string;
  }): Promise<Result<void, NotFoundError | ConflictError>> {
    const item = await this.items.findById(command.itemId);
    if (item?.ownerId !== command.ownerId || item.toProps().status !== 'owned' || item.locked) {
      return err(itemNotFound());
    }
    const updated = await this.items.update(item.markTraded(this.clock.now()));
    return updated ? ok(undefined) : err(new ConflictError('item_version_conflict'));
  }
}

/**
 * Deshace una entrega (`ReleaseTradedItem`) cuando el intercambio no llega a completarse: el
 * ítem vuelve a estar en propiedad, solo si sigue siendo de quien lo dio y figura como vendido.
 */
export class RestoreTradedItem {
  constructor(
    private readonly items: ItemRepository,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    itemId: string;
    ownerId: string;
  }): Promise<Result<void, NotFoundError | ConflictError>> {
    const item = await this.items.findById(command.itemId);
    if (item?.ownerId !== command.ownerId || item.toProps().status !== 'sold') {
      return err(itemNotFound());
    }
    const updated = await this.items.update(item.returnFromTrade(this.clock.now()));
    return updated ? ok(undefined) : err(new ConflictError('item_version_conflict'));
  }
}
