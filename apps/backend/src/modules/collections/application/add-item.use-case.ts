import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { DomainEventPublisher } from '../../../shared-kernel/application/ports/domain-event-publisher.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { NotFoundError, ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { Item, type ItemDetailsInput } from '../domain/item.js';
import { collectionNotFound } from './collection-errors.js';
import type { ItemContextResolver } from './item-context-resolver.js';
import type { CollectionRepository } from './ports/collection-repository.js';
import type { ItemRepository } from './ports/item-repository.js';

export interface AddItemCommand {
  readonly userId: string;
  readonly collectionId: string;
  readonly kind: string;
  readonly details: Omit<ItemDetailsInput, 'attributes'> & { readonly attributes: unknown };
}

/** Alta manual de un ítem en una colección propia. */
export class AddItem {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly items: ItemRepository,
    private readonly contexts: ItemContextResolver,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {}

  async execute(command: AddItemCommand): Promise<Result<Item, NotFoundError | ValidationError>> {
    const collection = await this.collections.findOwned(command.collectionId, command.userId);
    if (!collection) return err(collectionNotFound());
    const resolved = await this.contexts.resolve(
      collection,
      command.kind,
      command.details.attributes,
    );
    if (!resolved.ok) return resolved;
    const item = Item.add({
      id: this.ids.next(),
      collectionId: collection.id,
      ownerId: command.userId,
      kind: command.kind,
      details: { ...command.details, attributes: resolved.value.attributes },
      context: resolved.value.context,
      now: this.clock.now(),
    });
    if (!item.ok) return item;
    await this.items.insert(item.value);
    await this.events.publish(item.value.pullEvents());
    return ok(item.value);
  }
}
