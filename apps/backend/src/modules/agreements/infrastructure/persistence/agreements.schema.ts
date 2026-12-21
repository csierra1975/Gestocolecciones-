import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

/** Un ítem del acuerdo tal como era al registrarlo. */
export interface AgreementItemRow {
  readonly itemId: string;
  readonly title: string;
}

/**
 * Acuerdos de compraventa o intercambio entre dos personas (ADR 072). Las claves foráneas de
 * `proposer_id` y `counterparty_id` a `users` (ON DELETE CASCADE) se declaran solo en la
 * migración. Los ítems se guardan por id y título, sin clave foránea: el historial sobrevive a
 * que se borren. Mientras el acuerdo está abierto, sus ítems llevan su id en `items.locked_by`.
 */
export const agreements = pgTable(
  'agreements',
  {
    id: uuid('id').primaryKey(),
    kind: text('kind').notNull(),
    proposerId: uuid('proposer_id').notNull(),
    counterpartyId: uuid('counterparty_id').notNull(),
    proposerItems: jsonb('proposer_items').$type<AgreementItemRow[]>().notNull(),
    counterpartyItems: jsonb('counterparty_items').$type<AgreementItemRow[]>().notNull(),
    priceMinor: bigint('price_minor', { mode: 'number' }),
    priceCurrency: text('price_currency'),
    pricePaidBy: text('price_paid_by'),
    delivery: text('delivery').notNull(),
    shippingCostMinor: bigint('shipping_cost_minor', { mode: 'number' }),
    shippingCurrency: text('shipping_currency'),
    shippingPaidBy: text('shipping_paid_by'),
    shippingDetails: text('shipping_details'),
    terms: text('terms'),
    status: text('status').notNull(),
    proposerConfirmed: boolean('proposer_confirmed').notNull().default(false),
    counterpartyConfirmed: boolean('counterparty_confirmed').notNull().default(false),
    version: integer('version').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    fulfilledAt: timestamp('fulfilled_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    check('agreements_kind_check', sql`${table.kind} in ('sale', 'exchange')`),
    check(
      'agreements_status_check',
      sql`${table.status} in ('proposed', 'accepted', 'rejected', 'cancelled', 'fulfilled')`,
    ),
    check('agreements_delivery_check', sql`${table.delivery} in ('in_person', 'shipping')`),
    check(
      'agreements_distinct_people_check',
      sql`${table.proposerId} <> ${table.counterpartyId}`,
    ),
    check(
      'agreements_price_check',
      sql`(${table.priceMinor} is null) = (${table.priceCurrency} is null) and (${table.priceMinor} is null) = (${table.pricePaidBy} is null) and (${table.priceMinor} is null or ${table.priceMinor} > 0)`,
    ),
    check(
      'agreements_shipping_cost_check',
      sql`(${table.shippingCostMinor} is null) = (${table.shippingCurrency} is null) and (${table.shippingCostMinor} is null) = (${table.shippingPaidBy} is null) and (${table.shippingCostMinor} is null or ${table.shippingCostMinor} >= 0)`,
    ),
    check(
      'agreements_paid_by_check',
      sql`coalesce(${table.pricePaidBy}, 'proposer') in ('proposer', 'counterparty') and coalesce(${table.shippingPaidBy}, 'proposer') in ('proposer', 'counterparty')`,
    ),
    index('agreements_proposer_idx').on(table.proposerId, table.updatedAt, table.id),
    index('agreements_counterparty_idx').on(table.counterpartyId, table.updatedAt, table.id),
  ],
);

export type AgreementRow = typeof agreements.$inferSelect;
