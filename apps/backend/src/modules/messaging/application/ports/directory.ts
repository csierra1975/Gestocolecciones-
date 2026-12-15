export interface PersonRef {
  readonly userId: string;
  readonly handle: string;
  readonly displayName: string | null;
  /** Desde cuándo existe su perfil: sirve para tratar con más cautela las cuentas nuevas. */
  readonly since: Date;
}

/** Perfiles públicos de las personas (lo sabe `profiles`). */
export interface Directory {
  findByHandle(handle: string): Promise<PersonRef | null>;
  find(userIds: readonly string[]): Promise<PersonRef[]>;
}

export const DIRECTORY = Symbol('Directory');
