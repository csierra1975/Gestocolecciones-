import type { CurrencyCode } from '../../../shared-kernel/domain/currency.js';
import type { ExchangeRateRepository } from '../application/ports/exchange-rate-ports.js';
import type { DailyRates } from '../domain/daily-rates.js';

const day = (date: string, rates: Record<string, string>): DailyRates => ({
  date,
  source: 'ecb',
  perEur: new Map(Object.entries(rates) as [CurrencyCode, string][]),
});

const plain = (rates: DailyRates | null) =>
  rates && { date: rates.date, source: rates.source, perEur: Object.fromEntries(rates.perEur) };

/** Contrato de ExchangeRateRepository, para el fake y el adaptador de PostgreSQL. */
export function exchangeRateRepositoryContract(
  name: string,
  setup: () => Promise<ExchangeRateRepository>,
) {
  describe(`ExchangeRateRepository (${name})`, () => {
    let repo: ExchangeRateRepository;

    beforeEach(async () => {
      repo = await setup();
    });

    it('sin tipos guardados no hay últimos tipos', async () => {
      expect(await repo.latest()).toBeNull();
    });

    it('devuelve los tipos del día más reciente, con sus decimales exactos', async () => {
      await repo.save(day('2026-12-16', { USD: '1.0523', JPY: '162.45', GBP: '0.85733' }));
      await repo.save(day('2026-12-14', { USD: '1.04' }));

      expect(plain(await repo.latest())).toEqual({
        date: '2026-12-16',
        source: 'ecb',
        perEur: { USD: '1.0523', JPY: '162.45', GBP: '0.85733' },
      });
    });

    it('guardar otra vez el mismo día sustituye sus tipos', async () => {
      await repo.save(day('2026-12-16', { USD: '1.0523', JPY: '162.45' }));
      await repo.save(day('2026-12-16', { USD: '1.06' }));

      expect(plain(await repo.latest())?.perEur).toEqual({ USD: '1.06' });
    });
  });
}
