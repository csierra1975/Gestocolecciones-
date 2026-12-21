import type {
  PublicCollection as PublicCollectionDto,
  PublicCollectionSummary as PublicCollectionSummaryDto,
  PublicItem as PublicItemDto,
} from '@gestocolecciones/contracts';
import {
  publicCustomFields,
  toConditionDto,
  type SharedCollection,
  type SharedItemView,
} from '../../collections/index.js';
import type { Profile } from '../../profiles/index.js';

/*
 * DTO públicos construidos campo a campo (nunca con un spread de la entidad): un dato nuevo
 * no sale al público sin decidirlo aquí. Ver ADR 035.
 */

export function toPublicCollectionSummaryDto({
  collection,
  itemCount,
}: SharedCollection): PublicCollectionSummaryDto {
  return {
    // El id real solo sale si es pública; con enlace, el identificador del enlace (ADR 081).
    id: collection.publicRef,
    typeId: collection.typeId,
    name: collection.name,
    description: collection.description,
    itemCount,
    publishedAt: collection.publishedAt?.toISOString() ?? null,
  };
}

export function toPublicCollectionDto(
  shared: SharedCollection,
  owner: Profile | null,
): PublicCollectionDto {
  const { collection } = shared;
  const ownerProps = owner?.toProps();
  return {
    ...toPublicCollectionSummaryDto(shared),
    // findShared solo devuelve colecciones con enlace o públicas.
    visibility: collection.visibility === 'public' ? 'public' : 'unlisted',
    owner: ownerProps ? { handle: ownerProps.handle, displayName: ownerProps.displayName } : null,
    customFields: publicCustomFields(collection).map((field) => ({
      key: field.key,
      label: field.label,
      dataType: field.dataType,
      ...(field.options
        ? { options: field.options.map(({ value, label }) => ({ value, label })) }
        : {}),
    })),
  };
}

export function toPublicItemDto(item: SharedItemView): PublicItemDto {
  return {
    id: item.id,
    collectionId: item.collectionId,
    kind: item.kind,
    title: item.title,
    description: item.description,
    status: item.status,
    quantity: item.quantity,
    condition: item.condition ? toConditionDto(item.condition) : null,
    tags: [...item.tags],
    attributes: { ...item.attributes },
    customValues: { ...item.customValues },
    platformId: item.platformId,
    catalogEntryId: item.catalogEntryId,
    createdAt: item.createdAt.toISOString(),
  };
}
