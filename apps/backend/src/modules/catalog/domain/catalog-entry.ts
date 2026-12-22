/** Referencia a la obra en un proveedor externo (IGDB, RAWG...). */
export interface ExternalReference {
  readonly provider: string;
  readonly externalId: string;
  readonly url: string | null;
}

/**
 * Datos de la ficha que identifican la obra fuera de cualquier proveedor. Dos ediciones pueden
 * compartir un ISBN, así que no son únicos.
 */
export const IDENTIFIER_SCHEMES = ['isbn13'] as const;
export type IdentifierScheme = (typeof IDENTIFIER_SCHEMES)[number];

export interface CatalogIdentifier {
  readonly scheme: IdentifierScheme;
  readonly value: string;
}

export interface CatalogEntryProps {
  readonly id: string;
  readonly typeId: string;
  readonly kind: string;
  readonly title: string;
  /** Metadatos de la obra (sinopsis, fechas y PVP por plataforma y región...). */
  readonly data: Readonly<Record<string, unknown>>;
  readonly externalRefs: readonly ExternalReference[];
  readonly fetchedAt: Date | null;
}

/**
 * Ficha compartida de una obra (ADR 005). Varios ítems de distintos usuarios apuntan a la
 * misma ficha; lo que cada usuario edita se guarda como override en su ítem, nunca aquí.
 * Se rellena desde proveedores de metadatos en la fase 3.
 */
export class CatalogEntry {
  private constructor(private readonly props: CatalogEntryProps) {}

  static restore(props: CatalogEntryProps): CatalogEntry {
    return new CatalogEntry({ ...props, externalRefs: [...props.externalRefs] });
  }

  get id(): string {
    return this.props.id;
  }
  get typeId(): string {
    return this.props.typeId;
  }
  get kind(): string {
    return this.props.kind;
  }
  get title(): string {
    return this.props.title;
  }
  /** Título normalizado para buscar sin mayúsculas, acentos ni espacios repetidos. */
  get normalizedTitle(): string {
    return normalizeTitle(this.props.title);
  }
  get data(): Readonly<Record<string, unknown>> {
    return this.props.data;
  }
  get externalRefs(): readonly ExternalReference[] {
    return this.props.externalRefs;
  }
  /** Identificadores que traen sus datos (ISBN), para encontrarla sin preguntar fuera. */
  get identifiers(): readonly CatalogIdentifier[] {
    return IDENTIFIER_SCHEMES.flatMap((scheme) => {
      const value = this.props.data[scheme];
      return typeof value === 'string' && value !== '' ? [{ scheme, value }] : [];
    });
  }
  get fetchedAt(): Date | null {
    return this.props.fetchedAt;
  }

  referenceFor(provider: string): ExternalReference | undefined {
    return this.props.externalRefs.find((ref) => ref.provider === provider);
  }

  /**
   * Ficha con los datos que el proveedor da hoy. Sin datos (la obra ya no está en el
   * proveedor) se conserva lo que había y solo se anota la consulta, para no reintentarla
   * en cada pasada.
   */
  refreshed(snapshot: CatalogEntrySnapshot | null, at: Date): CatalogEntry {
    if (!snapshot) return new CatalogEntry({ ...this.props, fetchedAt: at });
    return new CatalogEntry({
      ...this.props,
      title: snapshot.title,
      data: { ...this.props.data, ...snapshot.data },
      externalRefs: this.props.externalRefs.map((ref) =>
        ref.provider === snapshot.provider ? { ...ref, url: snapshot.url ?? ref.url } : ref,
      ),
      fetchedAt: at,
    });
  }
}

/** Datos de una obra tal como los da hoy un proveedor. */
export interface CatalogEntrySnapshot {
  readonly provider: string;
  readonly title: string;
  readonly url: string | null;
  readonly data: Readonly<Record<string, unknown>>;
}

export function normalizeTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Trigramas de un texto ya normalizado, como los calcula `pg_trgm` (palabra con relleno). */
function trigramsOf(text: string): Set<string> {
  const grams = new Set<string>();
  for (const word of text.split(' ').filter((w) => w !== '')) {
    const padded = `  ${word} `;
    for (let i = 0; i + 3 <= padded.length; i++) grams.add(padded.slice(i, i + 3));
  }
  return grams;
}

/**
 * Parecido entre dos títulos de 0 a 1, el mismo que `similarity()` de `pg_trgm`: trigramas
 * comunes entre trigramas totales. Lo usan las búsquedas en memoria para comportarse igual
 * que PostgreSQL.
 */
export function titleSimilarity(a: string, b: string): number {
  const left = trigramsOf(normalizeTitle(a));
  const right = trigramsOf(normalizeTitle(b));
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const gram of left) if (right.has(gram)) shared += 1;
  return shared / (left.size + right.size - shared);
}
