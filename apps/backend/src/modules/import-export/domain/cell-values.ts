import { parseCurrency } from '../../../shared-kernel/domain/currency.js';

/**
 * Lectura de celdas de un CSV escrito a mano o exportado de una hoja de cálculo: números con
 * coma o punto decimal, fechas ISO o españolas y booleanos en español o inglés. Cada función
 * devuelve `undefined` si el texto no vale.
 */

const TRUE_WORDS = new Set(['true', 'yes', 'y', 'si', 'sí', 's', '1', 'x']);
const FALSE_WORDS = new Set(['false', 'no', 'n', '0']);

export function parseBoolean(text: string): boolean | undefined {
  const word = text.trim().toLowerCase();
  if (TRUE_WORDS.has(word)) return true;
  if (FALSE_WORDS.has(word)) return false;
  return undefined;
}

const isDigit = (char: string): boolean => char >= '0' && char <= '9';

/** Todos los caracteres cumplen la condición (cadena vacía incluida). */
function everyChar(text: string, test: (char: string) => boolean): boolean {
  for (const char of text) if (!test(char)) return false;
  return true;
}

/**
 * Número decimal: «12.5», «12,5», «1.234,50» o «1,234.50». Con los dos separadores, el
 * último es el decimal. Se ignoran espacios y símbolos de moneda.
 */
export function parseDecimal(text: string): number | undefined {
  let clean = '';
  for (const char of text.trim()) {
    if (isDigit(char) || char === ',' || char === '.' || char === '-') clean += char;
    else if (!'  €$£¥'.includes(char)) return undefined;
  }
  const lastComma = clean.lastIndexOf(',');
  const lastDot = clean.lastIndexOf('.');
  const decimal = lastComma > lastDot ? ',' : '.';
  const thousands = decimal === ',' ? '.' : ',';
  const normalized = clean.split(thousands).join('').replace(decimal, '.');
  if (!isPlainNumber(normalized)) return undefined;
  return Number(normalized);
}

/** «-12.5»: signo opcional, dígitos y como mucho un punto con dígitos a los dos lados. */
function isPlainNumber(text: string): boolean {
  const body = text.startsWith('-') ? text.slice(1) : text;
  const [whole = '', fraction, ...rest] = body.split('.');
  if (rest.length > 0 || whole.length === 0 || !everyChar(whole, isDigit)) return false;
  return fraction === undefined || (fraction.length > 0 && everyChar(fraction, isDigit));
}

export function parseInteger(text: string): number | undefined {
  const value = parseDecimal(text);
  return value !== undefined && Number.isSafeInteger(value) ? value : undefined;
}

/** Fecha en `AAAA-MM-DD` o `DD/MM/AAAA` (también con guiones o puntos); devuelve ISO. */
export function parseDate(text: string): string | undefined {
  const trimmed = text.trim();
  const parts = trimmed.split(/[-/.]/);
  if (parts.length !== 3 || !parts.every((part) => part.length > 0 && everyChar(part, isDigit))) {
    return undefined;
  }
  const [a = '', b = '', c = ''] = parts;
  const [year, month, day] = a.length === 4 ? [a, b, c] : [c, b, a];
  if (year.length !== 4) return undefined;
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : undefined;
}

/** Decimales de una moneda según ISO 4217 (EUR 2, JPY 0...). */
export function fractionDigits(currency: string): number {
  return (
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

/**
 * «1.200», «12,500» o «1.234.567»: grupos de tres cifras con un solo tipo de separador. Un
 * importe no lleva tres decimales, así que ahí el separador es de miles.
 */
const GROUPED_THOUSANDS = /^[1-9]\d{0,2}([.,])\d{3}(?:\1\d{3})*$/u;

/** Quita el separador de miles de un importe, salvo en monedas con tres decimales (KWD). */
function withoutThousands(text: string, currency: string): string {
  const digits = text.replace(/[\s€$£¥]/gu, '');
  if (!GROUPED_THOUSANDS.test(digits) || fractionDigits(currency) >= 3) return text;
  return digits.replace(/[.,]/gu, '');
}

/**
 * Importe en la moneda indicada, o en otra si la celda la lleva al final («12,50 USD»).
 * Devuelve unidades mínimas (céntimos).
 */
export function parseMoney(
  text: string,
  defaultCurrency: string,
): { amountMinor: number; currency: string } | undefined {
  const trimmed = text.trim();
  const tail = trimmed.slice(-3);
  const hasCode = trimmed.length > 3 && everyChar(tail, (c) => c >= 'A' && c <= 'Z');
  const currency = hasCode ? tail : defaultCurrency;
  if (!parseCurrency(currency)) return undefined;
  const amount = parseDecimal(withoutThousands(hasCode ? trimmed.slice(0, -3) : trimmed, currency));
  if (amount === undefined || amount < 0) return undefined;
  return { amountMinor: Math.round(amount * 10 ** fractionDigits(currency)), currency };
}

/** Lista separada por barras verticales: «es|en». */
export function parseList(text: string): string[] {
  return text
    .split('|')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}
