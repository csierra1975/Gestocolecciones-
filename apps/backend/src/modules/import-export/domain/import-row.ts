/** Problema de una fila: `path` es la columna o el campo y `code` una clave estable. */
export interface RowIssue {
  readonly path: string;
  readonly code: string;
}

/** Valores de una fila ya convertidos, listos para crear el ítem. */
export interface RowValues {
  readonly title: string | null;
  readonly barcode: string | null;
  readonly platformText: string | null;
  readonly platformId: string | null;
  readonly kind: string;
  readonly status?: string;
  readonly quantity?: number;
  readonly conditionGrade?: string;
  readonly acquiredAt?: string;
  readonly purchasePrice?: { readonly amountMinor: number; readonly currency: string };
  readonly purchasePlace?: string;
  readonly description?: string;
  readonly tags?: readonly string[];
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly customValues: Readonly<Record<string, unknown>>;
}

export type ImportMatch = 'pending' | 'matched' | 'ambiguous' | 'unmatched' | 'invalid';
export type UnmatchedReason = 'not_found' | 'unavailable' | 'not_searchable';
export type ImportOutcome = 'imported' | 'failed' | 'skipped';

export interface ImportCandidate {
  readonly provider: string;
  readonly externalId: string;
  readonly title: string;
  readonly releaseYear: number | null;
  readonly platformIds: readonly string[];
  readonly coverUrl: string | null;
  readonly score: number;
}

export type ImportSelection =
  | { readonly kind: 'candidate'; readonly provider: string; readonly externalId: string }
  | { readonly kind: 'manual' }
  | { readonly kind: 'skip' };

export interface ImportRowState {
  readonly line: number;
  readonly values: RowValues;
  readonly match: ImportMatch;
  readonly unmatchedReason: UnmatchedReason | null;
  readonly candidates: readonly ImportCandidate[];
  readonly selection: ImportSelection | null;
  readonly issues: readonly RowIssue[];
  readonly outcome: ImportOutcome | null;
  readonly itemId: string | null;
}

/** Fila recién leída: con errores no se puede importar; si no, queda pendiente de identificar. */
export function newRow(
  line: number,
  values: RowValues,
  issues: readonly RowIssue[],
): ImportRowState {
  const invalid = issues.length > 0;
  return {
    line,
    values,
    match: invalid ? 'invalid' : 'pending',
    unmatchedReason: null,
    candidates: [],
    selection: invalid ? { kind: 'skip' } : null,
    issues,
    outcome: null,
    itemId: null,
  };
}

/** Puntuación a partir de la cual un candidato único se toma como coincidencia segura. */
export const SAFE_MATCH_SCORE = 0.9;
/** Ventaja mínima sobre el segundo candidato para que el primero sea «seguro». */
export const SAFE_MATCH_MARGIN = 0.15;

/** Coincidencia según la puntuación de los candidatos (ordenados de mejor a peor). */
export function matchOf(candidates: readonly ImportCandidate[]): ImportMatch {
  const [best, second] = candidates;
  if (!best) return 'unmatched';
  const clear = !second || best.score - second.score >= SAFE_MATCH_MARGIN;
  return best.score >= SAFE_MATCH_SCORE && clear ? 'matched' : 'ambiguous';
}
