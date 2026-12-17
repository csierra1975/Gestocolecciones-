import type { ReportKind } from '@gestocolecciones/contracts';
import type { FindPublicContent } from '../../collections/index.js';
import type { FindProfiles, GetPublicProfile, SeverFollows } from '../../profiles/index.js';
import type { FindComment, RemoveComment } from '../../social/index.js';
import type {
  CommentRemover,
  Follows,
  People,
  PersonRef,
  ReportableTarget,
  ReportTargets,
} from '../application/ports/moderation-sources.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Qué se puede denunciar, a través de los casos de uso que exportan los otros módulos. */
export class ModuleReportTargets implements ReportTargets {
  constructor(
    private readonly findComment: FindComment,
    private readonly findContent: FindPublicContent,
    private readonly people: People,
  ) {}

  async find(kind: ReportKind, target: string): Promise<ReportableTarget | null> {
    if (kind === 'user') {
      const person = await this.people.findByHandle(target);
      return person
        ? {
            ownerId: person.userId,
            label: `@${person.handle}`,
            context: { collectionId: null, itemId: null, handle: person.handle },
          }
        : null;
    }
    // Los ids no válidos no existen: ni siquiera se consultan.
    if (!UUID.test(target)) {
      return null;
    }
    if (kind === 'comment') {
      return this.comment(target);
    }
    return this.content(kind, target);
  }

  private async comment(id: string): Promise<ReportableTarget | null> {
    const comment = await this.findComment.execute({ commentId: id });
    if (!comment || comment.isDeleted) {
      return null;
    }
    const p = comment.toProps();
    // El enlace al contenido comentado, mientras siga siendo público.
    const content = await this.findContent.execute(
      p.targetKind === 'collections'
        ? { collectionIds: [p.targetId], itemIds: [] }
        : { collectionIds: [], itemIds: [p.targetId] },
    );
    const item = content.items[0];
    return {
      ownerId: p.authorId,
      label: p.body,
      context: {
        collectionId:
          p.targetKind === 'collections'
            ? (content.collections[0]?.id ?? null)
            : (item?.collectionId ?? null),
        itemId: p.targetKind === 'items' ? (item?.id ?? null) : null,
        handle: null,
      },
    };
  }

  private async content(kind: 'collection' | 'item', id: string): Promise<ReportableTarget | null> {
    const content = await this.findContent.execute(
      kind === 'collection'
        ? { collectionIds: [id], itemIds: [] }
        : { collectionIds: [], itemIds: [id] },
    );
    const item = content.items[0];
    const collection =
      kind === 'collection'
        ? content.collections[0]
        : content.collections.find((c) => c.id === item?.collectionId);
    if (!collection) {
      return null;
    }
    return {
      ownerId: collection.ownerId,
      label: kind === 'collection' ? collection.name : (item?.toProps().title ?? ''),
      context: {
        collectionId: collection.id,
        itemId: kind === 'item' ? (item?.id ?? null) : null,
        handle: null,
      },
    };
  }
}

/** Retira comentarios a través del caso de uso que exporta social. */
export class SocialCommentRemover implements CommentRemover {
  constructor(private readonly removeComment: RemoveComment) {}

  async remove(commentId: string, moderator: { userId: string; role: string }): Promise<void> {
    // Que ya estuviera retirado no es un error: el resultado buscado es el mismo.
    await this.removeComment.execute({ userId: moderator.userId, commentId });
  }
}

/** Perfiles públicos, a través de los casos de uso que exporta profiles. */
export class ProfilesPeople implements People {
  constructor(
    private readonly findProfiles: FindProfiles,
    private readonly getProfile: GetPublicProfile,
  ) {}

  async findByHandle(handle: string): Promise<PersonRef | null> {
    const found = await this.getProfile.execute({ handle });
    return found.ok ? toPerson(found.value.toProps()) : null;
  }

  async find(userIds: readonly string[]): Promise<PersonRef[]> {
    const profiles = await this.findProfiles.execute({ userIds });
    return profiles.map((profile) => toPerson(profile.toProps()));
  }
}

/** Cortar seguimientos, a través del caso de uso que exporta profiles. */
export class ProfilesFollows implements Follows {
  constructor(private readonly severFollows: SeverFollows) {}

  sever(firstId: string, secondId: string): Promise<void> {
    return this.severFollows.execute({ firstId, secondId });
  }
}

function toPerson(p: { userId: string; handle: string; displayName: string | null }): PersonRef {
  return { userId: p.userId, handle: p.handle, displayName: p.displayName };
}
