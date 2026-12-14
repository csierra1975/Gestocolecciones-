/** Referencia a la obra en un proveedor externo (IGDB, RAWG...). */
export interface ExternalReference {
  readonly provider: string;
  readonly externalId: string;
  readonly url: string | null;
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
  get fetchedAt(): Date | null {
    return this.props.fetchedAt;
  }

  referenceFor(provider: string): ExternalReference | undefined {
    return this.props.externalRefs.find((ref) => ref.provider === provider);
  }
}

export function normalizeTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
