/** Longitudes de los códigos GS1 habituales: EAN-8, UPC-A, EAN-13 y GTIN-14. */
const GS1_LENGTHS: readonly number[] = [8, 12, 13, 14];

/**
 * ¿Es un código de barras GS1 (EAN-8, UPC-A, EAN-13 o GTIN-14) con el dígito de control
 * correcto? Un código mal leído por la cámara casi nunca lo cumple, y así el índice no se llena
 * de basura (ADR 054).
 */
export function isValidBarcode(code: string): boolean {
  if (!GS1_LENGTHS.includes(code.length)) return false;
  let sum = 0;
  for (let i = 0; i < code.length; i++) {
    const digit = code.charCodeAt(code.length - 1 - i) - 48;
    if (digit < 0 || digit > 9) return false;
    // El dígito de control es el primero por la derecha; los pares siguientes pesan 3.
    if (i > 0) sum += i % 2 === 1 ? digit * 3 : digit;
  }
  const check = code.charCodeAt(code.length - 1) - 48;
  return (10 - (sum % 10)) % 10 === check;
}
