import type { TargetKind } from '../../domain/comment.js';

/** Qué colecciones e ítems son públicos ahora mismo (lo sabe `collections`). */
export interface PublicTargets {
  isPublic(kind: TargetKind, id: string): Promise<boolean>;
  /** Quién es la dueña de un destino público (`null` si no es público). */
  ownerOf(kind: TargetKind, id: string): Promise<string | null>;
}

export interface AuthorRef {
  readonly userId: string;
  readonly handle: string;
  readonly displayName: string | null;
  /** Desde cuándo existe su perfil: sirve para tratar con más cautela las cuentas nuevas. */
  readonly since: Date;
}

/** Perfiles públicos de las personas (lo sabe `profiles`). */
export interface Authors {
  find(userIds: readonly string[]): Promise<AuthorRef[]>;
}

export const PUBLIC_TARGETS = Symbol('PublicTargets');
export const AUTHORS = Symbol('Authors');
