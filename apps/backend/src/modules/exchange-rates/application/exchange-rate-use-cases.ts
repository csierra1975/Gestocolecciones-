import type { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import { convertMinor, crossRate, dailyRates, type DailyRates } from '../domain/daily-rates.js';
import type { ExchangeRateRepository, ExchangeRateSource } from './ports/exchange-rate-ports.js';

/** Descarga los últimos tipos publicados, los valida y los guarda. Devuelve su fecha. */
export class RefreshExchangeRates {
  constructor(
    private readonly source: ExchangeRateSource,
    private readonly repository: ExchangeRateRepository,
  ) {}

  async execute(): Promise<Result<{ date: string; currencies: number }, ValidationError>> {
    const published = await this.source.latest();
    const rates = dailyRates({ ...published, source: this.source.source });
    if (!rates.ok) return rates;
    await this.repository.save(rates.value);
    return ok({ date: rates.value.date, currencies: rates.value.perEur.size });
  }
}

/** Resultado de convertir unos importes con los tipos de un día. */
export interface Conversion {
  readonly currency: string;
  /** Día de los tipos usados. */
  readonly ratesDate: string;
  readonly source: string;
  /** Cuánto vale 1 unidad de cada moneda de origen en la de destino (la usada). */
  readonly rates: readonly { readonly currency: string; readonly rate: string }[];
  /** Cada importe convertido, en el mismo orden; null si esa moneda no tiene tipo. */
  readonly amountsMinor: readonly (number | null)[];
}

/**
 * Convierte importes a una moneda con los últimos tipos guardados y dice qué tipos usó.
 * null si aún no hay tipos o si la moneda de destino no tiene tipo de referencia.
 */
export class ConvertAmounts {
  constructor(private readonly repository: ExchangeRateRepository) {}

  async execute(query: {
    to: string;
    amounts: readonly { readonly currency: string; readonly amountMinor: number }[];
  }): Promise<Conversion | null> {
    const rates = await this.repository.latest();
    if (!rates || crossRate(rates, query.to, query.to) === null) return null;
    return convertWith(rates, query.to, query.amounts);
  }
}

function convertWith(
  rates: DailyRates,
  to: string,
  amounts: readonly { readonly currency: string; readonly amountMinor: number }[],
): Conversion {
  const used = new Map<string, string>();
  const amountsMinor = amounts.map(({ currency, amountMinor }) => {
    const converted = convertMinor(rates, amountMinor, currency, to);
    const rate = currency === to ? null : crossRate(rates, currency, to);
    if (converted !== null && rate !== null) used.set(currency, rate);
    return converted;
  });
  return {
    currency: to,
    ratesDate: rates.date,
    source: rates.source,
    rates: [...used]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, rate]) => ({ currency, rate })),
    amountsMinor,
  };
}
