import type { ExchangeRateRepository } from '../application/ports/exchange-rate-ports.js';
import type { DailyRates } from '../domain/daily-rates.js';

export class InMemoryExchangeRateRepository implements ExchangeRateRepository {
  private readonly days = new Map<string, DailyRates>();

  save(rates: DailyRates): Promise<void> {
    this.days.set(`${rates.source}|${rates.date}`, { ...rates, perEur: new Map(rates.perEur) });
    return Promise.resolve();
  }

  latest(): Promise<DailyRates | null> {
    const [newest] = [...this.days.values()].sort(
      (a, b) => b.date.localeCompare(a.date) || a.source.localeCompare(b.source),
    );
    return Promise.resolve(newest ?? null);
  }
}
