/** Texto para comparar: sin acentos, en minúsculas y con solo letras y números separados. */
export function normalizeText(text: string): string {
  let out = '';
  let pendingSpace = false;
  for (const char of text.normalize('NFD').toLowerCase()) {
    if (isCombiningMark(char)) continue;
    if (isAlphanumeric(char)) {
      if (pendingSpace && out.length > 0) out += ' ';
      out += char;
      pendingSpace = false;
    } else {
      pendingSpace = true;
    }
  }
  return out;
}

const isCombiningMark = (char: string): boolean => {
  const code = char.charCodeAt(0);
  return code >= 0x300 && code <= 0x36f;
};

const isAlphanumeric = (char: string): boolean =>
  char.toLowerCase() !== char.toUpperCase() || (char >= '0' && char <= '9');

/** Cabecera de columna comparable: minúsculas, sin acentos y con `_` entre palabras. */
export function normalizeHeader(header: string): string {
  const trimmed = header.trim();
  if (trimmed.toLowerCase().startsWith('cf.')) return `cf.${trimmed.slice(3).trim()}`;
  return normalizeText(trimmed).split(' ').join('_');
}

function bigrams(text: string): string[] {
  const compact = ` ${text} `;
  const pairs: string[] = [];
  for (let i = 0; i < compact.length - 1; i++) pairs.push(compact.slice(i, i + 2));
  return pairs;
}

/**
 * Parecido entre dos títulos de 0 a 1 (coeficiente de Dice sobre pares de letras de los
 * títulos normalizados). Resiste bien a mayúsculas, acentos, signos y palabras de más.
 */
export function titleSimilarity(a: string, b: string): number {
  const left = normalizeText(a);
  const right = normalizeText(b);
  if (left.length === 0 || right.length === 0) return 0;
  if (left === right) return 1;
  const counts = new Map<string, number>();
  for (const pair of bigrams(left)) counts.set(pair, (counts.get(pair) ?? 0) + 1);
  let shared = 0;
  const rightPairs = bigrams(right);
  for (const pair of rightPairs) {
    const count = counts.get(pair) ?? 0;
    if (count > 0) {
      shared++;
      counts.set(pair, count - 1);
    }
  }
  return (2 * shared) / (bigrams(left).length + rightPairs.length);
}
