import { and, desc, eq, or, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import { Money } from '../../../../shared-kernel/domain/money.js';
import type {
  AgreementRepository,
  Cursor,
  Page,
} from '../../application/ports/agreement-repository.js';
import {
  Agreement,
  type AgreementKind,
  type AgreementParty,
  type AgreementStatus,
  type DeliveryMethod,
} from '../../domain/agreement.js';
import { agreements, type AgreementRow } from './agreements.schema.js';

export class DrizzleAgreementRepository implements AgreementRepository {
  constructor(private readonly db: Database) {}

  async findById(id: string): Promise<Agreement | null> {
    const [row] = await this.db.select().from(agreements).where(eq(agreements.id, id)).limit(1);
    return row ? toAgreement(row) : null;
  }

  async insert(agreement: Agreement): Promise<void> {
    await this.db.insert(agreements).values(toRow(agreement));
  }

  async update(agreement: Agreement): Promise<boolean> {
    // Los términos no cambian tras registrarse: solo se escribe el estado.
    const p = agreement.toProps();
    const updated = await this.db
      .update(agreements)
      .set({
        status: p.status,
        proposerConfirmed: p.proposerConfirmed,
        counterpartyConfirmed: p.counterpartyConfirmed,
        acceptedAt: p.acceptedAt,
        fulfilledAt: p.fulfilledAt,
        version: p.version,
        updatedAt: p.updatedAt,
      })
      .where(and(eq(agreements.id, p.id), eq(agreements.version, p.version - 1)))
      .returning({ id: agreements.id });
    return updated.length === 1;
  }

  async page(
    userId: string,
    filter: { status?: AgreementStatus | undefined },
    limit: number,
    after?: Cursor,
  ): Promise<Page<Agreement>> {
    const conditions: SQL[] = [
      or(eq(agreements.proposerId, userId), eq(agreements.counterpartyId, userId)) as SQL,
    ];
    if (filter.status) conditions.push(eq(agreements.status, filter.status));
    if (after) {
      conditions.push(
        sql`(${agreements.updatedAt}, ${agreements.id}) < (${new Date(after.value)}, ${after.id})`,
      );
    }
    const rows = await this.db
      .select()
      .from(agreements)
      .where(and(...conditions))
      .orderBy(desc(agreements.updatedAt), desc(agreements.id))
      .limit(limit + 1);
    const items = rows.slice(0, limit).map(toAgreement);
    const last = rows.length > limit ? rows[limit - 1] : undefined;
    return { items, next: last ? { value: last.updatedAt.toISOString(), id: last.id } : null };
  }
}

function toRow(agreement: Agreement): AgreementRow {
  const p = agreement.toProps();
  return {
    id: p.id,
    kind: p.kind,
    proposerId: p.proposerId,
    counterpartyId: p.counterpartyId,
    proposerItems: p.proposerItems.map((i) => ({ ...i })),
    counterpartyItems: p.counterpartyItems.map((i) => ({ ...i })),
    priceMinor: p.price?.amountMinor ?? null,
    priceCurrency: p.price?.currency ?? null,
    pricePaidBy: p.pricePaidBy,
    delivery: p.delivery,
    shippingCostMinor: p.shippingCost?.amountMinor ?? null,
    shippingCurrency: p.shippingCost?.currency ?? null,
    shippingPaidBy: p.shippingPaidBy,
    shippingDetails: p.shippingDetails,
    terms: p.terms,
    status: p.status,
    proposerConfirmed: p.proposerConfirmed,
    counterpartyConfirmed: p.counterpartyConfirmed,
    version: p.version,
    createdAt: p.createdAt,
    acceptedAt: p.acceptedAt,
    fulfilledAt: p.fulfilledAt,
    updatedAt: p.updatedAt,
  };
}

function toMoney(amountMinor: number | null, currency: string | null): Money | null {
  if (amountMinor === null || currency === null) return null;
  const money = Money.of(amountMinor, currency);
  return money.ok ? money.value : null;
}

/** Las restricciones CHECK garantizan los valores; los cast solo protegen los tipos. */
function toAgreement(row: AgreementRow): Agreement {
  return Agreement.restore({
    id: row.id,
    kind: row.kind as AgreementKind,
    proposerId: row.proposerId,
    counterpartyId: row.counterpartyId,
    proposerItems: row.proposerItems,
    counterpartyItems: row.counterpartyItems,
    price: toMoney(row.priceMinor, row.priceCurrency),
    pricePaidBy: row.pricePaidBy as AgreementParty | null,
    delivery: row.delivery as DeliveryMethod,
    shippingCost: toMoney(row.shippingCostMinor, row.shippingCurrency),
    shippingPaidBy: row.shippingPaidBy as AgreementParty | null,
    shippingDetails: row.shippingDetails,
    terms: row.terms,
    status: row.status as AgreementStatus,
    proposerConfirmed: row.proposerConfirmed,
    counterpartyConfirmed: row.counterpartyConfirmed,
    version: row.version,
    createdAt: row.createdAt,
    acceptedAt: row.acceptedAt,
    fulfilledAt: row.fulfilledAt,
    updatedAt: row.updatedAt,
  });
}
