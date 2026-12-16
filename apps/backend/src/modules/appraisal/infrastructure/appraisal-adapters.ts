import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { GetCollection, ListItems } from '../../collections/index.js';
import type { AppraisalSource } from '../application/ports/ports.js';
import { REPORTED_STATUSES, type AppraisalLine } from '../domain/appraisal-report.js';

const PAGE_SIZE = 200;
/** Tope de ítems de un informe: el PDF se genera en memoria. */
export const MAX_REPORT_ITEMS = 5000;

/** Los ítems de la colección, a través de los casos de uso que exporta collections. */
export class CollectionsAppraisalSource implements AppraisalSource {
  constructor(
    private readonly getCollection: GetCollection,
    private readonly listItems: ListItems,
  ) {}

  async read(
    userId: string,
    collectionId: string,
  ): Promise<
    Result<{ name: string; lines: readonly AppraisalLine[]; truncated: boolean }, NotFoundError>
  > {
    const collection = await this.getCollection.execute({ userId, collectionId });
    if (!collection.ok) return collection;
    const lines: AppraisalLine[] = [];
    let truncated = false;
    let after: Parameters<ListItems['execute']>[0]['after'];
    do {
      const page = await this.listItems.execute({
        userId,
        collectionId,
        filters: {},
        sort: { field: 'title', direction: 'asc' },
        limit: PAGE_SIZE,
        ...(after ? { after } : {}),
      });
      if (!page.ok) break;
      for (const item of page.value.items) {
        const details = item.details();
        if (!REPORTED_STATUSES.includes(details.status)) continue;
        if (lines.length >= MAX_REPORT_ITEMS) {
          truncated = true;
          break;
        }
        lines.push({
          title: details.title,
          status: details.status,
          quantity: details.quantity,
          conditionGrade: details.condition?.grade ?? null,
          acquiredAt: details.acquiredAt,
          purchasePrice: details.purchasePrice
            ? {
                amountMinor: details.purchasePrice.amountMinor,
                currency: details.purchasePrice.currency,
              }
            : null,
          purchasePlace: details.purchasePlace,
        });
      }
      after = truncated ? undefined : (page.value.next ?? undefined);
    } while (after);
    return ok({ name: collection.value.name, lines, truncated });
  }
}
