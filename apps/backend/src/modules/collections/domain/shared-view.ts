import type { Collection } from './collection.js';
import type { ConditionReport } from './condition-report.js';
import type { CustomField } from './custom-field.js';
import type { Item, ItemStatus } from './item.js';

/**
 * Lo que otra persona ve de un ítem en una colección compartida (enlace o pública). Es una
 * lista blanca: el precio y el lugar de compra, la fecha de adquisición, los campos del tipo
 * marcados como privados (números de serie) y los campos propios no públicos no salen nunca.
 */
export interface SharedItemView {
  readonly id: string;
  readonly collectionId: string;
  readonly kind: string;
  readonly title: string;
  readonly description: string | null;
  readonly status: ItemStatus;
  readonly quantity: number;
  readonly condition: ConditionReport | null;
  readonly tags: readonly string[];
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly customValues: Readonly<Record<string, unknown>>;
  readonly platformId: string | null;
  readonly catalogEntryId: string | null;
  readonly createdAt: Date;
}

/** Campos del tipo que se pueden enseñar, por clase de ítem (la lista blanca de `attributes`). */
export type PublicAttributeKeys = (kind: string) => ReadonlySet<string>;

/** Campos propios de la colección cuyo valor se comparte. */
export function publicCustomFields(collection: Collection): readonly CustomField[] {
  return collection.customFields.filter((field) => field.public);
}

export function sharedItemView(
  item: Item,
  collection: Collection,
  publicAttributeKeys: PublicAttributeKeys,
): SharedItemView {
  const p = item.toProps();
  const attributeKeys = publicAttributeKeys(p.kind);
  const customKeys = new Set(publicCustomFields(collection).map((field) => field.key));
  return {
    id: p.id,
    collectionId: collection.publicRef,
    kind: p.kind,
    title: p.title,
    description: p.description,
    status: p.status,
    quantity: p.quantity,
    condition: p.condition,
    tags: p.tags,
    attributes: pick(p.attributes, attributeKeys),
    customValues: pick(p.customValues, customKeys),
    platformId: p.platformId,
    catalogEntryId: p.catalogEntryId,
    createdAt: p.createdAt,
  };
}

function pick(
  values: Readonly<Record<string, unknown>>,
  keys: ReadonlySet<string>,
): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([key]) => keys.has(key)));
}
