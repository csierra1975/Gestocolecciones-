import type {
  ExportDocument,
  ExportFileFormat,
} from '../../application/ports/export-file-format.js';
import { fractionDigits } from '../../domain/cell-values.js';
import type { ExportItem } from '../../domain/row-writer.js';

/** Versión del formato JSON: sube si cambia de forma incompatible. */
export const JSON_EXPORT_VERSION = 1;

/**
 * Copia completa en JSON (ADR 033): la colección, sus campos propios y cada ítem con todos sus
 * datos, para guardarla o llevarla a otra herramienta.
 */
export class JsonExportFormat implements ExportFileFormat {
  readonly name = 'json';
  readonly extension = 'json';
  readonly contentType = 'application/json; charset=utf-8';

  write(document: ExportDocument): Uint8Array {
    const { collection, items, exportedAt } = document;
    const { schema } = collection;
    const body = {
      format: 'gestocolecciones-export',
      version: JSON_EXPORT_VERSION,
      exportedAt: exportedAt.toISOString(),
      collection: {
        name: collection.name,
        type: collection.typeId,
        currency: schema.currency,
        customFields: schema.customFields.map((field) => ({
          key: field.key,
          label: field.label,
          dataType: field.dataType,
          ...(field.options ? { options: field.options } : {}),
        })),
      },
      items: items.map((item) => ({
        ...itemBody(item),
        platform: item.platformId ? schema.platforms.nameOf(item.platformId) : null,
      })),
    };
    return new TextEncoder().encode(`${JSON.stringify(body, null, 2)}\n`);
  }
}

function itemBody(item: ExportItem) {
  const price = item.purchasePrice;
  return {
    kind: item.kind,
    title: item.title,
    platformId: item.platformId,
    status: item.status,
    quantity: item.quantity,
    condition: item.conditionGrade,
    acquiredAt: item.acquiredAt,
    purchasePrice: price
      ? {
          amount: (price.amountMinor / 10 ** fractionDigits(price.currency)).toFixed(
            fractionDigits(price.currency),
          ),
          amountMinor: price.amountMinor,
          currency: price.currency,
        }
      : null,
    purchasePlace: item.purchasePlace,
    description: item.description,
    tags: item.tags,
    attributes: item.attributes,
    customValues: item.customValues,
  };
}
