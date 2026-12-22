const LENGTH_13 = 13;

/**
 * ISBN-13 sin guiones a partir de un ISBN-13 o un ISBN-10 escritos o escaneados; `null` si no lo es
 * o el dígito de control no cuadra. Un ISBN-13 es también el EAN-13 del código de barras.
 */
export function toIsbn13(text: string): string | null {
  const code = text.replace(/^\s*isbn(?:-1[03])?:?/i, '').replace(/[\s-]/g, '');
  if (/^97[89]\d{10}$/.test(code)) {
    return checkDigit13(code) === code.at(-1) ? code : null;
  }
  if (!/^\d{9}[\dXx]$/.test(code)) return null;
  const sum = Array.from(code).reduce(
    (total, char, i) => total + (10 - i) * (char.toUpperCase() === 'X' ? 10 : Number(char)),
    0,
  );
  if (sum % 11 !== 0) return null;
  const body = `978${code.slice(0, 9)}`;
  return body + checkDigit13(body);
}

function checkDigit13(code: string): string {
  const sum = Array.from(code.slice(0, LENGTH_13 - 1)).reduce(
    (total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 1 : 3),
    0,
  );
  return String((10 - (sum % 10)) % 10);
}
