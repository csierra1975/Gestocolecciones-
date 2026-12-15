import type { ActivityType } from '../domain/activity-entry.js';
import type { ActivityEntry } from '../domain/activity-entry.js';
import type {
  ActivityCursor,
  ActivityPageRequest,
  ActivityRepository,
} from './ports/activity-repository.js';
import type {
  ActorRef,
  CommunityLookup,
  PublicCollectionRef,
  PublicContentLookup,
  PublicItemRef,
} from './ports/activity-sources.js';

/** Una entrada lista para enseñar: solo contenido público de personas con perfil. */
export interface ActivityView {
  readonly id: string;
  readonly type: ActivityType;
  readonly occurredAt: Date;
  readonly actor: ActorRef;
  readonly collection: PublicCollectionRef;
  /** Ítems visibles de la vista previa (vacío al publicar una colección). */
  readonly items: readonly PublicItemRef[];
  readonly itemCount: number;
}

export interface ActivityViewPage {
  readonly entries: readonly ActivityView[];
  readonly next: ActivityCursor | null;
}

/** Vueltas máximas a la proyección para llenar una página cuando hay entradas ocultas. */
const MAX_ROUNDS = 5;

/**
 * Lee la proyección y se queda con lo que hoy es público: colecciones públicas, ítems no
 * ocultos y personas con perfil. Si eso deja la página corta, lee más (con un límite).
 */
class ActivityReader {
  constructor(
    private readonly entries: ActivityRepository,
    private readonly content: PublicContentLookup,
    private readonly community: CommunityLookup,
  ) {}

  async read(request: ActivityPageRequest): Promise<ActivityViewPage> {
    const views: ActivityView[] = [];
    let after = request.after;
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const page = await this.entries.page({ ...request, ...(after ? { after } : {}) });
      const resolved = await this.resolve(page.entries);
      for (const [index, entry] of page.entries.entries()) {
        const view = resolved.get(entry.id);
        if (view) views.push(view);
        if (views.length === request.limit) {
          const isLast = index === page.entries.length - 1;
          return { entries: views, next: isLast && !page.next ? null : cursorOf(entry) };
        }
      }
      if (!page.next) return { entries: views, next: null };
      after = page.next;
    }
    return { entries: views, next: after ?? null };
  }

  private async resolve(entries: readonly ActivityEntry[]): Promise<Map<string, ActivityView>> {
    const props = entries.map((e) => e.toProps());
    const [content, actors] = await Promise.all([
      this.content.find({
        collectionIds: props.map((p) => p.collectionId),
        itemIds: props.flatMap((p) => p.itemIds),
      }),
      this.community.actors(props.map((p) => p.actorId)),
    ]);
    const collections = new Map(content.collections.map((c) => [c.id, c]));
    const items = new Map(content.items.map((i) => [i.id, i]));
    const people = new Map(actors.map((a) => [a.userId, a]));
    const views = new Map<string, ActivityView>();
    for (const p of props) {
      const collection = collections.get(p.collectionId);
      const actor = people.get(p.actorId);
      if (!collection || !actor) continue;
      const shown = p.itemIds.flatMap((id) => {
        const item = items.get(id);
        return item && item.collectionId === p.collectionId ? [item] : [];
      });
      if (p.type === 'item_added' && shown.length === 0) continue;
      views.set(p.id, {
        id: p.id,
        type: p.type,
        occurredAt: p.occurredAt,
        actor,
        collection,
        items: shown,
        itemCount: p.type === 'item_added' ? Math.max(p.itemCount, shown.length) : 0,
      });
    }
    return views;
  }
}

const cursorOf = (entry: ActivityEntry): ActivityCursor => {
  const p = entry.toProps();
  return { value: p.occurredAt.toISOString(), id: p.id };
};

/** Portal de novedades: lo último que se ha hecho público en toda la comunidad. */
export class GetPortal {
  private readonly reader: ActivityReader;

  constructor(
    entries: ActivityRepository,
    content: PublicContentLookup,
    community: CommunityLookup,
  ) {
    this.reader = new ActivityReader(entries, content, community);
  }

  execute(query: { limit: number; after?: ActivityCursor }): Promise<ActivityViewPage> {
    return this.reader.read(query);
  }
}

/** Feed de la persona: novedades públicas de la gente a la que sigue. */
export class GetFeed {
  private readonly reader: ActivityReader;

  constructor(
    entries: ActivityRepository,
    content: PublicContentLookup,
    private readonly community: CommunityLookup,
  ) {
    this.reader = new ActivityReader(entries, content, community);
  }

  async execute(query: {
    userId: string;
    limit: number;
    after?: ActivityCursor;
  }): Promise<ActivityViewPage> {
    const actorIds = await this.community.followeeIds(query.userId);
    if (actorIds.length === 0) return { entries: [], next: null };
    return this.reader.read({
      actorIds,
      limit: query.limit,
      ...(query.after ? { after: query.after } : {}),
    });
  }
}
