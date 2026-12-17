/**
 * Protección contra inyección de fórmulas en CSV (CWE-1236). Excel, LibreOffice y Google Sheets
 * ejecutan como fórmula una celda que empieza por `=`, `+`, `-` o `@` (y por tabulador o retorno
 * de carro, que algunos ignoran antes de evaluar). Al exportar se antepone un apóstrofo, que las
 * hojas de cálculo muestran como texto; al importar se quita, así el fichero hace el viaje de ida
 * y vuelta sin cambios.
 */
const FORMULA_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^[+-]?\d+(?:[.,]\d+)?$/;
const ESCAPED_FORMULA = /^'[=+\-@\t\r]/;

/** Neutraliza una celda que una hoja de cálculo interpretaría como fórmula. */
export function escapeFormula(cell: string): string {
  if (!FORMULA_START.test(cell) || PLAIN_NUMBER.test(cell)) return cell;
  return `'${cell}`;
}

/** Deshace `escapeFormula`: quita el apóstrofo solo cuando protegía una fórmula. */
export function unescapeFormula(cell: string): string {
  return ESCAPED_FORMULA.test(cell) ? cell.slice(1) : cell;
}
