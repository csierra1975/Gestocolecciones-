import type { MetadataProviderId } from './game-metadata.js';
import type { WorkFilters } from './work-query.js';

/** Datos propios de una obra, por clave, según la definición de su tipo de colección. */
export type WorkFacts = Readonly<Record<string, unknown>>;

/**
 * Obra de cualquier tipo en una búsqueda, tal como la da un proveedor o nuestro catálogo: lo
 * justo para elegir la correcta. `coverUrl` apunta a la CDN del proveedor y `sourceUrl` a la
 * página de la obra, para la atribución (ADR 028 y 084).
 */
export interface ProviderWork {
  readonly provider: MetadataProviderId;
  readonly externalId: string;
  readonly title: string;
  readonly releaseYear: number | null;
  readonly coverUrl: string | null;
  readonly sourceUrl: string;
  /** Datos propios del tipo que se conozcan; los que falten se omiten o van a `null`. */
  readonly facts: WorkFacts;
}

/** Ficha completa de una obra en un proveedor: base para la `CatalogEntry` (ADR 005). */
export interface ProviderWorkDetails extends ProviderWork {
  readonly summary: string | null;
  /** Fecha de lanzamiento en formato ISO (`AAAA-MM-DD`), si se conoce. */
  readonly releaseDate: string | null;
}

/** Lo que se añade a una obra al enseñarla: qué la distingue de otra con el mismo título. */
export interface WithSubtitle {
  readonly subtitle: string | null;
}
export type WorkCandidate = ProviderWork & WithSubtitle;
export type WorkDetails = ProviderWorkDetails & WithSubtitle;

/** «Expansión · 025/165»: los datos que distinguen la obra, en orden, los que se conozcan. */
export function subtitleOf(facts: WorkFacts, keys: readonly string[]): string | null {
  const parts = keys.flatMap((key) => {
    const value = facts[key];
    if (Array.isArray(value)) return value.length > 0 ? [value.join(', ')] : [];
    return typeof value === 'string' || typeof value === 'number' ? [String(value)] : [];
  });
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * Si una obra cumple los filtros de la búsqueda: `year` es el año de la obra y los demás, el
 * dato de la ficha con la misma clave (en las listas basta con que esté).
 */
export function matchesFilters(work: ProviderWork, filters: WorkFilters): boolean {
  return Object.entries(filters).every(([key, wanted]) => {
    const value = key === 'year' ? work.releaseYear : work.facts[key];
    return Array.isArray(value)
      ? value.some((one) => comparable(one) === comparable(wanted))
      : comparable(value) === comparable(wanted);
  });
}

function comparable(value: unknown): unknown {
  return typeof value === 'string' ? value.toLowerCase() : value;
}

/** Quita los datos de la ficha completa que no van en un candidato. */
export function toProviderWork(work: ProviderWorkDetails): ProviderWork {
  const { provider, externalId, title, releaseYear, coverUrl, sourceUrl, facts } = work;
  return { provider, externalId, title, releaseYear, coverUrl, sourceUrl, facts };
}
