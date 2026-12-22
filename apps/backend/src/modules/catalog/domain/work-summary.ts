/** Lo que un listado enseña de una ficha: portada, año, proveedor al que se atribuye y algún dato. */
export interface WorkSummary {
  readonly id: string;
  readonly coverUrl: string | null;
  readonly releaseYear: number | null;
  readonly provider: string | null;
  /** Datos propios del tipo que se han pedido, por clave; solo salen textos y listas de textos. */
  readonly facts: Readonly<Record<string, string | readonly string[]>>;
}

export interface RawWorkSummary {
  readonly id: string;
  readonly coverUrl: unknown;
  readonly releaseDate: unknown;
  /** Año suelto de las obras de las que no se sabe la fecha (libros). */
  readonly releaseYear?: unknown;
  readonly provider: string | null;
  readonly facts: Readonly<Record<string, unknown>>;
}

/** Los datos vienen de proveedores externos: solo pasa lo que tiene la forma esperada. */
export function workSummary(raw: RawWorkSummary): WorkSummary {
  return {
    id: raw.id,
    coverUrl: httpsUrl(raw.coverUrl),
    releaseYear: releaseYearOf(raw),
    provider: raw.provider,
    facts: Object.fromEntries(
      Object.entries(raw.facts).filter((fact): fact is [string, string | string[]] =>
        Array.isArray(fact[1]) ? fact[1].length > 0 && fact[1].every(isText) : isText(fact[1]),
      ),
    ),
  };
}

/** Año de una obra: el de su fecha o, si no se sabe, el que se guardó suelto. */
export function releaseYearOf(data: {
  readonly releaseDate?: unknown;
  readonly releaseYear?: unknown;
}): number | null {
  const date = isoDate(data.releaseDate);
  if (date) return Number(date.slice(0, 4)) || null;
  const year = data.releaseYear;
  return typeof year === 'number' && Number.isInteger(year) && year > 0 ? year : null;
}

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

export function httpsUrl(value: unknown): string | null {
  return typeof value === 'string' && value.startsWith('https://') && URL.canParse(value)
    ? value
    : null;
}

export function isoDate(value: unknown): string | null {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}
