import { and, desc, eq } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { ExchangeRateRepository } from '../../application/ports/exchange-rate-ports.js';
import { dailyRates, type DailyRates } from '../../domain/daily-rates.js';
import { exchangeRates } from './exchange-rates.schema.js';

export class DrizzleExchangeRateRepository implements ExchangeRateRepository {
  constructor(private readonly db: Database) {}

  async save(rates: DailyRates): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .delete(exchangeRates)
        .where(and(eq(exchangeRates.source, rates.source), eq(exchangeRates.rateDate, rates.date)));
      await tx.insert(exchangeRates).values(
        [...rates.perEur].map(([currency, rate]) => ({
          source: rates.source,
          rateDate: rates.date,
          currency,
          unitsPerEur: rate,
        })),
      );
    });
  }

  async latest(): Promise<DailyRates | null> {
    const [newest] = await this.db
      .select({ source: exchangeRates.source, rateDate: exchangeRates.rateDate })
      .from(exchangeRates)
      .orderBy(desc(exchangeRates.rateDate), exchangeRates.source)
      .limit(1);
    if (!newest) return null;
    const rows = await this.db
      .select({ currency: exchangeRates.currency, rate: exchangeRates.unitsPerEur })
      .from(exchangeRates)
      .where(
        and(eq(exchangeRates.source, newest.source), eq(exchangeRates.rateDate, newest.rateDate)),
      );
    // Pasa otra vez por la validación del dominio, que además quita los ceros de la escala.
    const rates = dailyRates({ date: newest.rateDate, source: newest.source, rates: rows });
    return rates.ok ? rates.value : null;
  }
}
