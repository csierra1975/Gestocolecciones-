import type { TargetKind } from '../../domain/comment.js';

export interface PublicTarget {
  readonly ownerId: string;
  readonly collectionId: string;
}

/** Qué colecciones e ítems son públicos ahora mismo (lo sabe `collections`). */
export interface PublicTargets {
  isPublic(kind: TargetKind, id: string): Promise<boolean>;
  /** Dueña y colección de un destino público (`null` si no es público). */
  locate(kind: TargetKind, id: string): Promise<PublicTarget | null>;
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

/**
 * ¿Modera esta persona ahora mismo? Se pregunta a la base de datos, no al token, que puede
 * tener hasta 15 minutos (lo sabe `identity`, ADR 055).
 */
export interface Moderators {
  isModerator(userId: string): Promise<boolean>;
}

export const PUBLIC_TARGETS = Symbol('PublicTargets');
export const MODERATORS = Symbol('Moderators');
export const AUTHORS = Symbol('Authors');
