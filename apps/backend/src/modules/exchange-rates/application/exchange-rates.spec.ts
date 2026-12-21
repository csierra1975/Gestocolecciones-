import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { FakeExchangeRateSource } from '../testing/fake-exchange-rate-source.js';
import { InMemoryExchangeRateRepository } from '../testing/in-memory-exchange-rate-repository.js';
import { ConvertAmounts, RefreshExchangeRates } from './exchange-rate-use-cases.js';

const PUBLISHED = {
  date: '2026-12-16',
  rates: [
    { currency: 'USD', rate: '1.0523' },
    { currency: 'JPY', rate: '162.45' },
  ],
};

describe('RefreshExchangeRates', () => {
  it('guarda los tipos publicados con su fecha y su fuente', async () => {
    const repository = new InMemoryExchangeRateRepository();
    const refresh = new RefreshExchangeRates(new FakeExchangeRateSource(PUBLISHED), repository);

    const result = await refresh.execute();

    expect(result).toEqual({ ok: true, value: { date: '2026-12-16', currencies: 2 } });
    const saved = await repository.latest();
    expect(saved?.source).toBe('ecb');
    expect(saved && Object.fromEntries(saved.perEur)).toEqual({ USD: '1.0523', JPY: '162.45' });
  });

  it('no guarda unos tipos inválidos', async () => {
    const repository = new InMemoryExchangeRateRepository();
    const source = new FakeExchangeRateSource({ date: 'ayer', rates: [] });

    const result = await new RefreshExchangeRates(source, repository).execute();

    expect(!result.ok && result.error).toBeInstanceOf(ValidationError);
    expect(await repository.latest()).toBeNull();
  });
});

describe('ConvertAmounts', () => {
  const withRates = async () => {
    const repository = new InMemoryExchangeRateRepository();
    await new RefreshExchangeRates(new FakeExchangeRateSource(PUBLISHED), repository).execute();
    return new ConvertAmounts(repository);
  };

  it('convierte cada importe y dice qué tipos usó y de qué día', async () => {
    const convert = await withRates();

    const result = await convert.execute({
      to: 'EUR',
      amounts: [
        { currency: 'EUR', amountMinor: 2000 },
        { currency: 'USD', amountMinor: 1500 },
        { currency: 'ARS', amountMinor: 900 },
        { currency: 'JPY', amountMinor: 1000 },
      ],
    });

    expect(result).toEqual({
      currency: 'EUR',
      ratesDate: '2026-12-16',
      source: 'ecb',
      rates: [
        { currency: 'JPY', rate: '0.00615574' },
        { currency: 'USD', rate: '0.95029934' },
      ],
      amountsMinor: [2000, 1425, null, 616],
    });
  });

  it('sin tipos guardados, o sin tipo para la moneda de destino, no convierte', async () => {
    const empty = new ConvertAmounts(new InMemoryExchangeRateRepository());
    expect(await empty.execute({ to: 'EUR', amounts: [] })).toBeNull();

    const convert = await withRates();
    expect(await convert.execute({ to: 'ARS', amounts: [] })).toBeNull();
  });
});
