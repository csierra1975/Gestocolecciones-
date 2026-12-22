/** Lo que un listado enseña de una ficha: portada, año, proveedor al que se atribuye y algún dato. */
export interface WorkSummary {
  readonly id: string;
  readonly coverUrl: string | null;
  readonly releaseYear: number | null;
  readonly provider: string | null;
  /** Datos propios del tipo que se han pedido, por clave; los que no sean texto no salen. */
  readonly facts: Readonly<Record<string, string>>;
}

export interface RawWorkSummary {
  readonly id: string;
  readonly coverUrl: unknown;
  readonly releaseDate: unknown;
  readonly provider: string | null;
  readonly facts: Readonly<Record<string, unknown>>;
}

/** Los datos vienen de proveedores externos: solo pasa lo que tiene la forma esperada. */
export function workSummary(raw: RawWorkSummary): WorkSummary {
  return {
    id: raw.id,
    coverUrl: httpsUrl(raw.coverUrl),
    releaseYear: Number(isoDate(raw.releaseDate)?.slice(0, 4)) || null,
    provider: raw.provider,
    facts: Object.fromEntries(
      Object.entries(raw.facts).filter(
        (fact): fact is [string, string] => typeof fact[1] === 'string' && fact[1] !== '',
      ),
    ),
  };
}

export function httpsUrl(value: unknown): string | null {
  return typeof value === 'string' && value.startsWith('https://') && URL.canParse(value)
    ? value
    : null;
}

export function isoDate(value: unknown): string | null {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}
