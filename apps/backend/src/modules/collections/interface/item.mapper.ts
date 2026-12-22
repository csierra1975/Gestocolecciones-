import type {
  ConditionReport as ConditionReportDto,
  Item as ItemDto,
  ListedItem as ListedItemDto,
} from '@gestocolecciones/contracts';
import type { BrowsedItem } from '../application/browse-items.use-case.js';
import type { ConditionReport } from '../domain/condition-report.js';
import type { Item } from '../domain/item.js';

/** DTO explícito del ítem: el propietario no se expone. */
export function toItemDto(item: Item): ItemDto {
  const p = item.toProps();
  return {
    id: p.id,
    collectionId: p.collectionId,
    kind: p.kind,
    title: p.title,
    description: p.description,
    status: p.status,
    quantity: p.quantity,
    condition: p.condition ? toConditionDto(p.condition) : null,
    acquiredAt: p.acquiredAt,
    tags: [...p.tags],
    purchasePrice: p.purchasePrice
      ? { amountMinor: p.purchasePrice.amountMinor, currency: p.purchasePrice.currency }
      : null,
    purchasePlace: p.purchasePlace,
    attributes: { ...p.attributes },
    customValues: { ...p.customValues },
    platformId: p.platformId,
    catalogEntryId: p.catalogEntryId,
    source: p.source,
    hidden: p.hidden,
    lockedByAgreementId: p.lockedBy,
    version: p.version,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

/** Ítem del listado: con la portada y el año de su obra y la clave de su grupo. */
export function toListedItemDto({ item, work, subtitle, group }: BrowsedItem): ListedItemDto {
  return {
    ...toItemDto(item),
    work: work
      ? {
          coverUrl: work.coverUrl,
          releaseYear: work.releaseYear,
          provider: work.provider,
          subtitle,
        }
      : null,
    group,
  };
}

export function toConditionDto(report: ConditionReport): ConditionReportDto {
  return {
    grade: report.grade,
    ...(report.seal ? { seal: report.seal } : {}),
    ...(report.components ? { components: report.components.map((c) => ({ ...c })) } : {}),
    ...(report.defects ? { defects: report.defects.map((d) => ({ ...d })) } : {}),
    ...(report.professionalGrading
      ? { professionalGrading: { ...report.professionalGrading } }
      : {}),
    ...(report.notes !== undefined ? { notes: report.notes } : {}),
  };
}
