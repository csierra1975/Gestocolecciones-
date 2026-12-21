import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { ConditionReport } from '../domain/condition-report.js';
import type { Item, ItemDetailsInput } from '../domain/item.js';
import {
  collectionNotFound,
  itemLocked,
  itemNotFound,
  itemVersionConflict,
} from './collection-errors.js';
import type { ItemQuery } from './get-item.use-case.js';
import type { ItemContextResolver } from './item-context-resolver.js';
import type { CollectionRepository } from './ports/collection-repository.js';
import type { ItemRepository } from './ports/item-repository.js';

/**
 * Cambios con semántica JSON Merge Patch: una clave ausente no cambia y `null` borra. En
 * `attributes` y `customValues` se aplica igual, clave a clave. La clase del ítem no se puede cambiar.
 */
export interface ItemPatch {
  readonly title?: string;
  readonly description?: string | null;
  readonly status?: string;
  readonly quantity?: number;
  readonly condition?: ConditionReport | null;
  readonly acquiredAt?: string | null;
  readonly tags?: readonly string[];
  readonly purchasePrice?: { readonly amountMinor: number; readonly currency: string } | null;
  readonly purchasePlace?: string | null;
  readonly attributes?: Readonly<Record<string, unknown>>;
  readonly customValues?: Readonly<Record<string, unknown>>;
  readonly hidden?: boolean;
}

export interface UpdateItemCommand extends ItemQuery {
  readonly expectedVersion?: number;
  readonly patch: ItemPatch;
}

export class UpdateItem {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly items: ItemRepository,
    private readonly contexts: ItemContextResolver,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: UpdateItemCommand,
  ): Promise<Result<Item, NotFoundError | ValidationError | ConflictError>> {
    const collection = await this.collections.findOwned(command.collectionId, command.userId);
    if (!collection) return err(collectionNotFound());
    const current = await this.items.findOwned(collection.id, command.itemId, command.userId);
    if (!current) return err(itemNotFound());
    if (command.expectedVersion !== undefined && command.expectedVersion !== current.version) {
      return err(itemVersionConflict());
    }
    // Reservado por un acuerdo: se puede retocar, pero no cambiar de estado (ADR 074).
    if (
      current.locked &&
      command.patch.status !== undefined &&
      command.patch.status !== current.details().status
    ) {
      return err(itemLocked());
    }
    // Los valores de campos que la colección ya no define se descartan al editar.
    const defined = new Set(collection.customFields.map((field) => field.key));
    const merged = applyPatch(current, command.patch, defined);
    const resolved = await this.contexts.resolve(
      collection,
      current.kind,
      merged.attributes,
      merged.customValues,
    );
    if (!resolved.ok) return resolved;
    const edited = current.edit(
      {
        ...merged,
        attributes: resolved.value.attributes,
        customValues: resolved.value.customValues,
      },
      resolved.value.context,
      this.clock.now(),
    );
    if (!edited.ok) return edited;
    if (!(await this.items.update(edited.value))) return err(itemVersionConflict());
    return ok(edited.value);
  }
}

function applyPatch(
  item: Item,
  patch: ItemPatch,
  definedCustomKeys: ReadonlySet<string>,
): ItemDetailsInput {
  const current = item.details();
  const price = current.purchasePrice;
  const withoutNulls = (values: Readonly<Record<string, unknown>>) =>
    Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null));
  const attributes = withoutNulls({ ...current.attributes, ...patch.attributes });
  const kept = Object.fromEntries(
    Object.entries(current.customValues).filter(([key]) => definedCustomKeys.has(key)),
  );
  const customValues = withoutNulls({ ...kept, ...patch.customValues });
  return {
    title: patch.title ?? current.title,
    description: 'description' in patch ? (patch.description ?? null) : current.description,
    status: patch.status ?? current.status,
    quantity: patch.quantity ?? current.quantity,
    condition: 'condition' in patch ? (patch.condition ?? null) : current.condition,
    acquiredAt: 'acquiredAt' in patch ? (patch.acquiredAt ?? null) : current.acquiredAt,
    tags: patch.tags ?? current.tags,
    purchasePrice:
      'purchasePrice' in patch
        ? (patch.purchasePrice ?? null)
        : price && { amountMinor: price.amountMinor, currency: price.currency },
    purchasePlace: 'purchasePlace' in patch ? (patch.purchasePlace ?? null) : current.purchasePlace,
    attributes,
    customValues,
    hidden: patch.hidden ?? current.hidden,
  };
}
