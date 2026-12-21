/** Lo que un listado enseña de una ficha: portada, año y proveedor al que se atribuye. */
export interface WorkSummary {
  readonly id: string;
  readonly coverUrl: string | null;
  readonly releaseYear: number | null;
  readonly provider: string | null;
}

export interface RawWorkSummary {
  readonly id: string;
  readonly coverUrl: unknown;
  readonly releaseDate: unknown;
  readonly provider: string | null;
}

/** Los datos vienen de proveedores externos: solo pasa lo que tiene la forma esperada. */
export function workSummary(raw: RawWorkSummary): WorkSummary {
  return {
    id: raw.id,
    coverUrl: httpsUrl(raw.coverUrl),
    releaseYear: Number(isoDate(raw.releaseDate)?.slice(0, 4)) || null,
    provider: raw.provider,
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
