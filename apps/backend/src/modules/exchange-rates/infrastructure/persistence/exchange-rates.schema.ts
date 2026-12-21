import { sql } from 'drizzle-orm';
import { check, date, numeric, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

/**
 * Tipos de cambio de referencia de cada día (ADR 069): unidades de cada moneda por 1 €. Se
 * guardan todos los días, así cada conversión puede decir con qué tipos se hizo.
 */
export const exchangeRates = pgTable(
  'exchange_rates',
  {
    source: text('source').notNull(),
    rateDate: date('rate_date', { mode: 'string' }).notNull(),
    currency: text('currency').notNull(),
    unitsPerEur: numeric('units_per_eur', { precision: 20, scale: 10 }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.source, table.rateDate, table.currency] }),
    check('exchange_rates_positive_check', sql`${table.unitsPerEur} > 0`),
  ],
);
