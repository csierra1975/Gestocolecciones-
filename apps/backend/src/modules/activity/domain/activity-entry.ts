/** Qué pasó: alguien añadió ítems a una colección o publicó una colección. */
export const ACTIVITY_TYPES = ['item_added', 'collection_published'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/** Ítems que se guardan para enseñar en una entrada agrupada. */
export const PREVIEW_ITEMS = 4;
/** Altas seguidas en la misma colección dentro de esta ventana se agrupan en una entrada. */
export const BUNDLE_WINDOW_MS = 60 * 60 * 1000;

export interface ActivityEntryProps {
  readonly id: string;
  readonly type: ActivityType;
  /** Quién lo hizo (dueña de la colección). */
  readonly actorId: string;
  readonly collectionId: string;
  /** Los primeros ítems añadidos, para la vista previa (como mucho `PREVIEW_ITEMS`). */
  readonly itemIds: readonly string[];
  /** Cuántos ítems se añadieron en total en esta entrada. */
  readonly itemCount: number;
  /** Último momento en que la entrada cambió; ordena el portal y el feed. */
  readonly occurredAt: Date;
}

/**
 * Entrada de la proyección del portal y el feed (ADR 037). Solo guarda ids: lo que se
 * enseña se resuelve al leer, así que lo que deja de ser público desaparece solo.
 */
export class ActivityEntry {
  private constructor(private readonly props: ActivityEntryProps) {}

  static itemAdded(input: {
    id: string;
    actorId: string;
    collectionId: string;
    itemId: string;
    at: Date;
  }): ActivityEntry {
    return new ActivityEntry({
      id: input.id,
      type: 'item_added',
      actorId: input.actorId,
      collectionId: input.collectionId,
      itemIds: [input.itemId],
      itemCount: 1,
      occurredAt: input.at,
    });
  }

  static collectionPublished(input: {
    id: string;
    actorId: string;
    collectionId: string;
    at: Date;
  }): ActivityEntry {
    return new ActivityEntry({
      id: input.id,
      type: 'collection_published',
      actorId: input.actorId,
      collectionId: input.collectionId,
      itemIds: [],
      itemCount: 0,
      occurredAt: input.at,
    });
  }

  static restore(props: ActivityEntryProps): ActivityEntry {
    return new ActivityEntry({ ...props, itemIds: [...props.itemIds] });
  }

  /**
   * Una importación o una tarde de catalogar no llena el portal: las altas seguidas en la
   * misma colección se suman a la última entrada si es reciente.
   */
  canAbsorbItem(collectionId: string, at: Date): boolean {
    return (
      this.props.type === 'item_added' &&
      this.props.collectionId === collectionId &&
      at.getTime() - this.props.occurredAt.getTime() <= BUNDLE_WINDOW_MS
    );
  }

  absorbItem(itemId: string, at: Date): ActivityEntry {
    const itemIds =
      this.props.itemIds.length < PREVIEW_ITEMS
        ? [...this.props.itemIds, itemId]
        : this.props.itemIds;
    return new ActivityEntry({
      ...this.props,
      itemIds,
      itemCount: this.props.itemCount + 1,
      occurredAt: at,
    });
  }

  get id(): string {
    return this.props.id;
  }

  get actorId(): string {
    return this.props.actorId;
  }

  toProps(): ActivityEntryProps {
    return { ...this.props, itemIds: [...this.props.itemIds] };
  }
}
