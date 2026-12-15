/** Lo que el portal enseña de una colección pública. */
export interface PublicCollectionRef {
  readonly id: string;
  readonly name: string;
}

/** Lo que el portal enseña de un ítem visible. */
export interface PublicItemRef {
  readonly id: string;
  readonly collectionId: string;
  readonly title: string;
  readonly kind: string;
  readonly platformId: string | null;
}

/** Cara pública de quien hizo algo. */
export interface ActorRef {
  readonly userId: string;
  readonly handle: string;
  readonly displayName: string | null;
}

/** Qué parte de unas colecciones e ítems es pública ahora mismo (módulo collections). */
export interface PublicContentLookup {
  find(query: { collectionIds: readonly string[]; itemIds: readonly string[] }): Promise<{
    readonly collections: readonly PublicCollectionRef[];
    readonly items: readonly PublicItemRef[];
  }>;
}

/** Perfiles públicos y seguimientos (módulo profiles). */
export interface CommunityLookup {
  /** Solo quien tiene perfil público. */
  actors(userIds: readonly string[]): Promise<readonly ActorRef[]>;
  followeeIds(userId: string): Promise<readonly string[]>;
}

export const PUBLIC_CONTENT_LOOKUP = Symbol('PublicContentLookup');
export const COMMUNITY_LOOKUP = Symbol('CommunityLookup');
