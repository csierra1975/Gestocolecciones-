import type {
  ExchangeRateSource,
  PublishedRates,
} from '../application/ports/exchange-rate-ports.js';

/** Fuente de tipos programable para los tests. */
export class FakeExchangeRateSource implements ExchangeRateSource {
  readonly source = 'ecb';
  calls = 0;

  constructor(private next: PublishedRates | Error = { date: '2026-12-16', rates: [] }) {}

  publish(next: PublishedRates | Error): void {
    this.next = next;
  }

  latest(): Promise<PublishedRates> {
    this.calls += 1;
    return this.next instanceof Error ? Promise.reject(this.next) : Promise.resolve(this.next);
  }
}
