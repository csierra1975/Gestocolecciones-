import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { DomainEventPublisher } from '../../../shared-kernel/application/ports/domain-event-publisher.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import {
  ValidationError,
  type ExternalServiceUnavailableError,
  type NotFoundError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { isItemSource, Item, type ItemDetailsInput, type ItemSource } from '../domain/item.js';
import { collectionNotFound } from './collection-errors.js';
import type { ItemContextResolver } from './item-context-resolver.js';
import type { CatalogLinker } from './ports/catalog-linker.js';
import type { CollectionRepository } from './ports/collection-repository.js';
import type { ItemRepository } from './ports/item-repository.js';

export interface AddItemCommand {
  readonly userId: string;
  readonly collectionId: string;
  readonly kind: string;
  readonly details: Omit<ItemDetailsInput, 'attributes'> & { readonly attributes: unknown };
  /** Juego elegido en el alta asistida: enlaza el ítem con su ficha del catálogo. */
  readonly metadata?: { readonly provider: string; readonly externalId: string } | undefined;
}

/** Alta de un ítem en una colección propia: manual o asistida desde un proveedor. */
export class AddItem {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly items: ItemRepository,
    private readonly contexts: ItemContextResolver,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
    private readonly catalog: CatalogLinker,
  ) {}

  async execute(
    command: AddItemCommand,
  ): Promise<Result<Item, NotFoundError | ValidationError | ExternalServiceUnavailableError>> {
    const collection = await this.collections.findOwned(command.collectionId, command.userId);
    if (!collection) return err(collectionNotFound());
    const resolved = await this.contexts.resolve(
      collection,
      command.kind,
      command.details.attributes,
      command.details.customValues ?? {},
    );
    if (!resolved.ok) return resolved;
    let origin: { catalogEntryId: string; source: Exclude<ItemSource, 'manual'> } | undefined;
    if (command.metadata) {
      const { provider, externalId } = command.metadata;
      if (!isItemSource(provider) || provider === 'manual') {
        return err(
          new ValidationError([{ path: 'metadata.provider', code: 'metadata.provider_unknown' }]),
        );
      }
      const linked = await this.catalog.link({
        provider,
        externalId,
        typeId: collection.typeId,
        kind: command.kind,
      });
      if (!linked.ok) return linked;
      origin = { catalogEntryId: linked.value.catalogEntryId, source: provider };
    }
    const item = Item.add({
      id: this.ids.next(),
      collectionId: collection.id,
      ownerId: command.userId,
      kind: command.kind,
      details: {
        ...command.details,
        attributes: resolved.value.attributes,
        customValues: resolved.value.customValues,
      },
      context: resolved.value.context,
      now: this.clock.now(),
      ...(origin ? { origin } : {}),
    });
    if (!item.ok) return item;
    await this.items.insert(item.value);
    await this.events.publish(item.value.pullEvents());
    return ok(item.value);
  }
}
