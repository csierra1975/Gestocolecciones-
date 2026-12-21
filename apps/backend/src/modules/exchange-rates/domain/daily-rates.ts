import { parseCurrency, type CurrencyCode } from '../../../shared-kernel/domain/currency.js';
import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

/** Moneda base de los tipos de referencia del BCE: cada tipo dice cuántas unidades vale 1 €. */
export const BASE_CURRENCY = 'EUR';

/** Decimales con los que se guardan y se operan los tipos (el BCE publica como mucho 4-6). */
export const RATE_DECIMALS = 10;
/** Decimales con los que se enseña un tipo cruzado (de una moneda a otra). */
export const CROSS_RATE_DECIMALS = 8;

const RATE_PATTERN = new RegExp(`^\\d{1,10}(\\.\\d{1,${String(RATE_DECIMALS)}})?$`);
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SCALE = 10n ** BigInt(RATE_DECIMALS);

/**
 * Tipos de cambio de referencia de un día, en unidades de cada moneda por 1 € (ADR 071).
 * Se guardan como texto decimal exacto y se opera con enteros (`bigint`), nunca con coma
 * flotante.
 */
export interface DailyRates {
  /** Día de los tipos (`YYYY-MM-DD`). */
  readonly date: string;
  /** Quién los publica (`ecb`). */
  readonly source: string;
  /** Unidades de cada moneda por 1 €, como texto decimal (`'1.0523'`). Sin el euro. */
  readonly perEur: ReadonlyMap<CurrencyCode, string>;
}

/** Valida unos tipos recién descargados: fecha, monedas ISO 4217 y tipos decimales positivos. */
export function dailyRates(input: {
  date: string;
  source: string;
  rates: readonly { currency: string; rate: string }[];
}): Result<DailyRates, ValidationError> {
  const issues: { path: string; code: string }[] = [];
  if (!DATE_PATTERN.test(input.date) || Number.isNaN(Date.parse(`${input.date}T00:00:00Z`))) {
    issues.push({ path: 'date', code: 'invalid_date' });
  }
  const perEur = new Map<CurrencyCode, string>();
  for (const [index, { currency, rate }] of input.rates.entries()) {
    const code = parseCurrency(currency);
    const scaled = parseRate(rate);
    if (!code || code === BASE_CURRENCY || perEur.has(code)) {
      issues.push({ path: `rates.${String(index)}.currency`, code: 'invalid_currency' });
    } else if (scaled === null) {
      issues.push({ path: `rates.${String(index)}.rate`, code: 'invalid_rate' });
    } else {
      perEur.set(code, formatScaled(scaled, RATE_DECIMALS));
    }
  }
  if (perEur.size === 0) issues.push({ path: 'rates', code: 'empty' });
  if (issues.length > 0) return err(new ValidationError(issues));
  return ok({ date: input.date, source: input.source, perEur });
}

/** Tipo decimal positivo escalado a `RATE_DECIMALS`, o null si no es válido. */
export function parseRate(value: string): bigint | null {
  if (!RATE_PATTERN.test(value)) return null;
  const [whole = '0', fraction = ''] = value.split('.');
  const scaled = BigInt(whole) * SCALE + BigInt(fraction.padEnd(RATE_DECIMALS, '0'));
  return scaled > 0n ? scaled : null;
}

/** Decimales de las unidades mínimas de una moneda (2 en EUR y USD, 0 en JPY). */
export function minorDigits(currency: string): number {
  return (
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

/** Tipo escalado de una moneda (el euro vale 1), o null si ese día no hay tipo. */
function scaledRate(rates: DailyRates, currency: string): bigint | null {
  if (currency === BASE_CURRENCY) return SCALE;
  const rate = rates.perEur.get(currency as CurrencyCode);
  return rate === undefined ? null : parseRate(rate);
}

/** División entera redondeando a la mitad hacia fuera del cero. */
function divideRounded(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < 0n !== denominator < 0n;
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  const quotient = (2n * n + d) / (2n * d);
  return negative ? -quotient : quotient;
}

function formatScaled(value: bigint, decimals: number): string {
  const digits = value.toString().padStart(decimals + 1, '0');
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = digits.slice(digits.length - decimals).replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

/**
 * Convierte un importe en unidades mínimas de `from` a unidades mínimas de `to` pasando por
 * el euro, con redondeo a la unidad mínima. null si falta el tipo de alguna de las dos.
 */
export function convertMinor(
  rates: DailyRates,
  amountMinor: number,
  from: string,
  to: string,
): number | null {
  if (from === to) return amountMinor;
  const fromRate = scaledRate(rates, from);
  const toRate = scaledRate(rates, to);
  if (fromRate === null || toRate === null) return null;
  const numerator = BigInt(amountMinor) * toRate * 10n ** BigInt(minorDigits(to));
  const denominator = fromRate * 10n ** BigInt(minorDigits(from));
  return Number(divideRounded(numerator, denominator));
}

/** Cuánto vale 1 unidad de `from` en `to`, como texto decimal, o null si falta algún tipo. */
export function crossRate(rates: DailyRates, from: string, to: string): string | null {
  const fromRate = scaledRate(rates, from);
  const toRate = scaledRate(rates, to);
  if (fromRate === null || toRate === null) return null;
  const scale = 10n ** BigInt(CROSS_RATE_DECIMALS);
  return formatScaled(divideRounded(toRate * scale, fromRate), CROSS_RATE_DECIMALS);
}
