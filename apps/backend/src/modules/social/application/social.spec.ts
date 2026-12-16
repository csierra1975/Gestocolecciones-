import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryBlockChecker } from '../../../shared-kernel/testing/in-memory-block-checker.js';
import { InMemoryRateLimiter } from '../../../shared-kernel/testing/in-memory-rate-limiter.js';
import { RecordingEventPublisher } from '../../../shared-kernel/testing/recording-event-publisher.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { InMemoryCommentRepository } from '../testing/in-memory-comment-repository.js';
import { InMemoryLikeRepository } from '../testing/in-memory-like-repository.js';
import { InMemoryRatingRepository } from '../testing/in-memory-rating-repository.js';
import {
  ESTABLISHED_COMMENTS,
  ListComments,
  NEW_ACCOUNT_COMMENTS,
  PostComment,
  RemoveComment,
} from './comment-use-cases.js';
import {
  GetLikeCount,
  GetLikeStatus,
  LIKES_PER_MINUTE,
  LikeTarget,
  UnlikeTarget,
} from './like-use-cases.js';
import {
  CountRatingsGiven,
  GetMyRatings,
  GetRatings,
  RATINGS_PER_MINUTE,
  RateTarget,
  UnrateTarget,
} from './rating-use-cases.js';
import type { AuthorRef, Authors, PublicTarget, PublicTargets } from './ports/social-sources.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const TARGET = '00000000-0000-7000-8000-00000000c001';
const COLLECTION = '00000000-0000-7000-8000-00000000c0aa';

class FakeWorld implements PublicTargets, Authors {
  readonly publicIds = new Set<string>([TARGET]);
  readonly profiles = new Map<string, AuthorRef>();

  isPublic(_kind: 'collections' | 'items', id: string): Promise<boolean> {
    return Promise.resolve(this.publicIds.has(id));
  }

  readonly owners = new Map<string, string>([[TARGET, ADA]]);

  locate(_kind: 'collections' | 'items', id: string): Promise<PublicTarget | null> {
    const ownerId = this.owners.get(id);
    return Promise.resolve(
      this.publicIds.has(id) && ownerId ? { ownerId, collectionId: COLLECTION } : null,
    );
  }

  find(userIds: readonly string[]): Promise<AuthorRef[]> {
    return Promise.resolve(userIds.flatMap((id) => this.profiles.get(id) ?? []));
  }
}

function setup() {
  const clock = new FixedClock(new Date('2026-06-01T10:00:00.000Z'));
  const world = new FakeWorld();
  const comments = new InMemoryCommentRepository();
  const likes = new InMemoryLikeRepository();
  const ratings = new InMemoryRatingRepository();
  const events = new RecordingEventPublisher();
  const limiter = new InMemoryRateLimiter(clock);
  const blocks = new InMemoryBlockChecker();
  const moderatorIds = new Set<string>();
  const moderators = { isModerator: (userId: string) => Promise.resolve(moderatorIds.has(userId)) };
  const old = new Date('2026-01-01T00:00:00.000Z');
  world.profiles.set(ADA, { userId: ADA, handle: 'ada', displayName: 'Ada', since: old });
  world.profiles.set(BOB, { userId: BOB, handle: 'bob', displayName: null, since: clock.now() });
  return {
    clock,
    world,
    comments,
    events,
    blocks,
    moderators: moderatorIds,
    post: new PostComment(
      comments,
      world,
      world,
      blocks,
      limiter,
      new SequentialIdGenerator('c'),
      clock,
      events,
    ),
    list: new ListComments(comments, world, world),
    remove: new RemoveComment(comments, moderators, clock),
    like: new LikeTarget(likes, world, blocks, limiter, clock),
    unlike: new UnlikeTarget(likes),
    count: new GetLikeCount(likes, world),
    status: new GetLikeStatus(likes),
    rate: new RateTarget(ratings, world, blocks, limiter, clock, events),
    given: new CountRatingsGiven(ratings),
    unrate: new UnrateTarget(ratings),
    ratings: new GetRatings(ratings, world),
    mine: new GetMyRatings(ratings),
  };
}

const kind = 'collections' as const;

describe('comentarios', () => {
  it('comenta, lista con el alias de la autora y sanea el cuerpo', async () => {
    const s = setup();
    const posted = await s.post.execute({
      userId: ADA,
      kind,
      targetId: TARGET,
      body: 'Qué **joya** <script>x</script>',
    });
    expect(posted.ok && posted.value.comment.toProps().body).toBe('Qué **joya** x');

    const page = await s.list.execute({ kind, targetId: TARGET, limit: 10 });
    expect(page.ok && page.value.entries.map((e) => e.author.handle)).toEqual(['ada']);
  });

  it('anuncia el comentario a quien es dueña, con el alias de quien comenta', async () => {
    const s = setup();
    await s.post.execute({ userId: BOB, kind, targetId: TARGET, body: 'hola' });
    expect(s.events.published).toMatchObject([
      {
        type: 'CommentPosted',
        authorId: BOB,
        authorHandle: 'bob',
        targetKind: 'collections',
        targetId: TARGET,
        collectionId: COLLECTION,
        ownerId: ADA,
      },
    ]);
  });

  it('rechaza un comentario vacío o demasiado largo', async () => {
    const s = setup();
    const empty = await s.post.execute({ userId: ADA, kind, targetId: TARGET, body: ' <b></b> ' });
    expect(!empty.ok && empty.error.kind).toBe('validation');
    const long = await s.post.execute({
      userId: ADA,
      kind,
      targetId: TARGET,
      body: 'a'.repeat(2001),
    });
    expect(!long.ok && long.error.code).toBe('validation_failed');
  });

  it('hace falta perfil y un destino público', async () => {
    const s = setup();
    const noProfile = await s.post.execute({ userId: 'x', kind, targetId: TARGET, body: 'hola' });
    expect(!noProfile.ok && noProfile.error.code).toBe('profile_required');
    s.world.publicIds.clear();
    const hidden = await s.post.execute({ userId: ADA, kind, targetId: TARGET, body: 'hola' });
    expect(!hidden.ok && hidden.error.code).toBe('target_not_found');
    const listed = await s.list.execute({ kind, targetId: TARGET, limit: 10 });
    expect(!listed.ok && listed.error.code).toBe('target_not_found');
  });

  it('el límite es más bajo para cuentas nuevas y vuelve al pasar la ventana', async () => {
    const s = setup();
    const send = (userId: string) =>
      s.post.execute({ userId, kind, targetId: TARGET, body: 'hola' });
    for (let i = 0; i < NEW_ACCOUNT_COMMENTS; i++) expect((await send(BOB)).ok).toBe(true);
    const blocked = await send(BOB);
    expect(!blocked.ok && blocked.error.kind).toBe('too_many_requests');
    expect(
      !blocked.ok && 'retryAfterSeconds' in blocked.error && blocked.error.retryAfterSeconds,
    ).toBeGreaterThan(0);

    for (let i = 0; i < ESTABLISHED_COMMENTS; i++) expect((await send(ADA)).ok).toBe(true);
    expect((await send(ADA)).ok).toBe(false);

    s.clock.advance(11 * 60 * 1000);
    expect((await send(BOB)).ok).toBe(true);
  });

  it('no saca los comentarios de quien borró su perfil', async () => {
    const s = setup();
    await s.post.execute({ userId: ADA, kind, targetId: TARGET, body: 'hola' });
    s.world.profiles.delete(ADA);
    const page = await s.list.execute({ kind, targetId: TARGET, limit: 10 });
    expect(page.ok && page.value.entries).toEqual([]);
  });

  it('lo retira su autora o quien modera, y nadie más', async () => {
    const s = setup();
    const posted = await s.post.execute({ userId: ADA, kind, targetId: TARGET, body: 'hola' });
    const id = posted.ok ? posted.value.comment.id : '';

    const other = await s.remove.execute({ userId: BOB, commentId: id });
    expect(!other.ok && other.error.kind).toBe('forbidden');
    s.moderators.add(BOB);
    expect((await s.remove.execute({ userId: BOB, commentId: id })).ok).toBe(true);

    const again = await s.remove.execute({ userId: ADA, commentId: id });
    expect(!again.ok && again.error.code).toBe('comment_not_found');
    const missing = await s.remove.execute({ userId: ADA, commentId: 'nada' });
    expect(!missing.ok && missing.error.code).toBe('comment_not_found');
    expect(s.comments.all()[0]?.isDeleted).toBe(true);
  });

  it('quien ya no modera no puede retirar comentarios ajenos', async () => {
    const s = setup();
    const posted = await s.post.execute({ userId: ADA, kind, targetId: TARGET, body: 'hola' });
    const id = posted.ok ? posted.value.comment.id : '';
    s.moderators.add(BOB);
    s.moderators.delete(BOB);

    const removed = await s.remove.execute({ userId: BOB, commentId: id });
    expect(!removed.ok && removed.error.kind).toBe('forbidden');
  });
});

describe('me gusta', () => {
  it('da y quita me gusta, y cuenta uno por persona', async () => {
    const s = setup();
    const target = { kind, targetId: TARGET };
    expect((await s.like.execute({ userId: ADA, ...target })).ok).toBe(true);
    expect((await s.like.execute({ userId: ADA, ...target })).ok).toBe(true);
    expect((await s.like.execute({ userId: BOB, ...target })).ok).toBe(true);
    expect(await s.count.execute(target)).toEqual({ ok: true, value: { count: 2 } });
    expect(await s.status.execute({ userId: ADA, ...target })).toEqual({ liked: true });

    await s.unlike.execute({ userId: ADA, ...target });
    expect(await s.status.execute({ userId: ADA, ...target })).toEqual({ liked: false });
    expect(await s.count.execute(target)).toEqual({ ok: true, value: { count: 1 } });
  });

  it('solo sobre destinos públicos', async () => {
    const s = setup();
    s.world.publicIds.clear();
    const liked = await s.like.execute({ userId: ADA, kind, targetId: TARGET });
    expect(!liked.ok && liked.error.code).toBe('target_not_found');
    const counted = await s.count.execute({ kind, targetId: TARGET });
    expect(!counted.ok && counted.error.code).toBe('target_not_found');
  });

  it('tiene límite por persona', async () => {
    const s = setup();
    for (let i = 0; i < LIKES_PER_MINUTE; i++) {
      expect((await s.like.execute({ userId: ADA, kind, targetId: TARGET })).ok).toBe(true);
    }
    const blocked = await s.like.execute({ userId: ADA, kind, targetId: TARGET });
    expect(!blocked.ok && blocked.error.kind).toBe('too_many_requests');
  });
});

describe('valoraciones', () => {
  const voters = ['b1', 'b2', 'b3', 'b4'];
  const vote = (
    s: ReturnType<typeof setup>,
    userId: string,
    value: number,
    dimension = 'curation',
  ) => s.rate.execute({ userId, kind, targetId: TARGET, dimension, value });
  const summary = async (s: ReturnType<typeof setup>) => {
    const result = await s.ratings.execute({ kind, targetId: TARGET });
    return result.ok ? result.value : [];
  };

  it('enseña todas las dimensiones del tipo, sin mediana hasta tener 3 votos', async () => {
    const s = setup();
    expect((await summary(s)).map((d) => [d.dimension, d.votes, d.median])).toEqual([
      ['curation', 0, null],
      ['presentation', 0, null],
      ['variety', 0, null],
    ]);
    await vote(s, voters[0] ?? '', 5);
    await vote(s, voters[1] ?? '', 1);
    expect((await summary(s))[0]).toEqual({ dimension: 'curation', votes: 2, median: null });
    await vote(s, voters[2] ?? '', 4);
    expect((await summary(s))[0]).toEqual({ dimension: 'curation', votes: 3, median: 4 });
  });

  it('la mediana resiste valores extremos y con un número par de votos es la media de los centrales', async () => {
    const s = setup();
    for (const [i, value] of [1, 1, 1, 5].entries()) await vote(s, voters[i] ?? '', value);
    expect((await summary(s))[0]?.median).toBe(1);
    await vote(s, 'b5', 5);
    await vote(s, 'b6', 5);
    expect((await summary(s))[0]?.median).toBe(3);
  });

  it('votar publica RatingGiven y cuenta los destinos valorados', async () => {
    const s = setup();
    await vote(s, 'b1', 4);
    await vote(s, 'b1', 5, 'variety');
    expect(s.events.published.filter((e) => e.type === 'RatingGiven')).toHaveLength(2);
    expect(await s.given.execute({ userId: 'b1' })).toBe(1);
    expect(await s.given.execute({ userId: 'b2' })).toBe(0);
  });

  it('un voto por persona: votar otra vez lo cambia, y quitarlo lo borra', async () => {
    const s = setup();
    await vote(s, 'b1', 1);
    await vote(s, 'b1', 5);
    await vote(s, 'b2', 5);
    await vote(s, 'b3', 5);
    expect((await summary(s))[0]).toEqual({ dimension: 'curation', votes: 3, median: 5 });
    expect(await s.mine.mine({ userId: 'b1', kind, targetId: TARGET })).toEqual([
      { dimension: 'curation', value: 5 },
    ]);

    const removed = await s.unrate.execute({
      userId: 'b1',
      kind,
      targetId: TARGET,
      dimension: 'curation',
    });
    expect(removed.ok).toBe(true);
    expect((await summary(s))[0]?.votes).toBe(2);
  });

  it('prohíbe valorar lo propio', async () => {
    const s = setup();
    const own = await vote(s, ADA, 5);
    expect(!own.ok && own.error.kind).toBe('forbidden');
    expect((await summary(s))[0]?.votes).toBe(0);
  });

  it('rechaza dimensiones de otro tipo y votos fuera de 1 a 5', async () => {
    const s = setup();
    const wrongDimension = await vote(s, 'b1', 3, 'appeal');
    expect(!wrongDimension.ok && wrongDimension.error.kind).toBe('validation');
    for (const value of [0, 6, 2.5, Number.NaN]) {
      const result = await vote(s, 'b1', value);
      expect(!result.ok && result.error.kind).toBe('validation');
    }
    const unrate = await s.unrate.execute({
      userId: 'b1',
      kind,
      targetId: TARGET,
      dimension: 'appeal',
    });
    expect(!unrate.ok && unrate.error.kind).toBe('validation');
  });

  it('solo sobre destinos públicos y con límite por persona', async () => {
    const s = setup();
    for (let i = 0; i < RATINGS_PER_MINUTE; i++) expect((await vote(s, 'b1', 3)).ok).toBe(true);
    const blocked = await vote(s, 'b1', 3);
    expect(!blocked.ok && blocked.error.kind).toBe('too_many_requests');

    s.world.publicIds.clear();
    const hidden = await vote(s, 'b2', 3);
    expect(!hidden.ok && hidden.error.code).toBe('target_not_found');
    const listed = await s.ratings.execute({ kind, targetId: TARGET });
    expect(!listed.ok && listed.error.code).toBe('target_not_found');
  });
});

describe('bloqueos (ADR 057)', () => {
  it('quien está bloqueado no comenta, no da me gusta ni valora lo de quien le bloqueó', async () => {
    const s = setup();
    s.blocks.block(ADA, BOB);
    const target = { kind, targetId: TARGET, userId: BOB };

    const comment = await s.post.execute({ ...target, body: 'hola' });
    expect(!comment.ok && comment.error.code).toBe('interaction_not_allowed');
    const like = await s.like.execute(target);
    expect(!like.ok && like.error.code).toBe('interaction_not_allowed');
    const rate = await s.rate.execute({ ...target, dimension: 'curation', value: 5 });
    expect(!rate.ok && rate.error.code).toBe('interaction_not_allowed');
  });

  it('también al revés: quien bloquea no interactúa con lo de la persona bloqueada', async () => {
    const s = setup();
    s.blocks.block(BOB, ADA);
    const like = await s.like.execute({ kind, targetId: TARGET, userId: BOB });
    expect(!like.ok && like.error.code).toBe('interaction_not_allowed');
  });
});
