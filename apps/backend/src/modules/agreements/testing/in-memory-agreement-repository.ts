import type {
  AgreementRepository,
  Cursor,
  Page,
} from '../application/ports/agreement-repository.js';
import { Agreement, type AgreementStatus } from '../domain/agreement.js';

const iso = (date: Date) => date.toISOString();

/** Fake en memoria del puerto AgreementRepository, con la misma semántica que el de PostgreSQL. */
export class InMemoryAgreementRepository implements AgreementRepository {
  private readonly rows = new Map<string, Agreement>();

  findById(id: string): Promise<Agreement | null> {
    const found = this.rows.get(id);
    return Promise.resolve(found ? Agreement.restore(found.toProps()) : null);
  }

  insert(agreement: Agreement): Promise<void> {
    if (this.rows.has(agreement.id)) {
      return Promise.reject(new Error(`Acuerdo duplicado: ${agreement.id}`));
    }
    this.rows.set(agreement.id, Agreement.restore(agreement.toProps()));
    return Promise.resolve();
  }

  update(agreement: Agreement): Promise<boolean> {
    const stored = this.rows.get(agreement.id);
    if (!stored || stored.version !== agreement.version - 1) return Promise.resolve(false);
    this.rows.set(agreement.id, Agreement.restore(agreement.toProps()));
    return Promise.resolve(true);
  }

  page(
    userId: string,
    filter: { status?: AgreementStatus | undefined },
    limit: number,
    after?: Cursor,
  ): Promise<Page<Agreement>> {
    const ordered = [...this.rows.values()]
      .map((a) => a.toProps())
      .filter((p) => p.proposerId === userId || p.counterpartyId === userId)
      .filter((p) => !filter.status || p.status === filter.status)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime() || b.id.localeCompare(a.id))
      .filter(
        (p) =>
          !after ||
          iso(p.updatedAt) < after.value ||
          (iso(p.updatedAt) === after.value && p.id < after.id),
      );
    const items = ordered.slice(0, limit).map((p) => Agreement.restore(p));
    const last = items.at(-1);
    const next =
      ordered.length > limit && last ? { value: iso(last.toProps().updatedAt), id: last.id } : null;
    return Promise.resolve({ items, next });
  }
}
