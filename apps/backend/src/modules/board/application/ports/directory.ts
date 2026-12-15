export interface PersonRef {
  readonly userId: string;
  readonly handle: string;
  readonly displayName: string | null;
  /** Desde cuándo existe su perfil: las cuentas nuevas tienen límites más bajos. */
  readonly since: Date;
}

/** Perfiles públicos de las personas (lo sabe `profiles`). */
export interface Directory {
  find(userIds: readonly string[]): Promise<PersonRef[]>;
}

export const DIRECTORY = Symbol('Directory');

/** Fichas del catálogo (lo sabe `catalog`). */
export interface Catalog {
  exists(entryId: string): Promise<boolean>;
}

export const CATALOG = Symbol('Catalog');
