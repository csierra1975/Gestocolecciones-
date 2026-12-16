import type { CommentRepository } from '../application/ports/comment-repository.js';
import type { LikeRepository } from '../application/ports/like-repository.js';
import type { RatingRepository } from '../application/ports/rating-repository.js';
import { Comment } from '../domain/comment.js';

export const SOCIAL_ADA = '00000000-0000-7000-8000-000000000001';
export const SOCIAL_BOB = '00000000-0000-7000-8000-000000000002';
const TARGET = '00000000-0000-7000-8000-00000000c001';
const OTHER = '00000000-0000-7000-8000-00000000c002';
const commentId = (n: number) => `00000000-0000-7000-8000-0000000c000${String(n)}`;
const at = (minutes: number) => new Date(Date.UTC(2026, 5, 1, 10, minutes));

function aComment(
  n: number,
  minutes: number,
  targetId = TARGET,
  kind: 'collections' | 'items' = 'collections',
) {
  const created = Comment.create({
    id: commentId(n),
    targetKind: kind,
    targetId,
    authorId: SOCIAL_ADA,
    rawBody: `Comentario ${String(n)}`,
    now: at(minutes),
  });
  if (!created.ok) throw new Error('fixture');
  return created.value;
}

/** Contrato de CommentRepository y LikeRepository, para los fakes y PostgreSQL. */
export function socialRepositoriesContract(
  name: string,
  setup: () => Promise<{
    comments: CommentRepository;
    likes: LikeRepository;
    ratings: RatingRepository;
  }>,
) {
  describe(`CommentRepository (${name})`, () => {
    let comments: CommentRepository;

    beforeEach(async () => {
      ({ comments } = await setup());
    });

    it('guarda y encuentra un comentario', async () => {
      const comment = aComment(1, 0);
      await comments.save(comment);
      expect((await comments.findById(commentId(1)))?.toProps()).toEqual(comment.toProps());
      expect(await comments.findById(commentId(9))).toBeNull();
    });

    it('pagina del más antiguo al más reciente, solo del destino pedido', async () => {
      await comments.save(aComment(1, 0));
      await comments.save(aComment(2, 1));
      await comments.save(aComment(3, 2));
      await comments.save(aComment(4, 3, OTHER));
      await comments.save(aComment(5, 4, TARGET, 'items'));

      const first = await comments.page({ kind: 'collections', targetId: TARGET, limit: 2 });
      expect(first.comments.map((c) => c.id)).toEqual([commentId(1), commentId(2)]);
      expect(first.next).toEqual({ value: at(1).toISOString(), id: commentId(2) });

      const second = await comments.page({
        kind: 'collections',
        targetId: TARGET,
        limit: 2,
        after: first.next ?? undefined,
      });
      expect(second.comments.map((c) => c.id)).toEqual([commentId(3)]);
      expect(second.next).toBeNull();
    });

    it('un comentario retirado deja de salir pero se puede encontrar', async () => {
      const comment = aComment(1, 0);
      await comments.save(comment);
      await comments.save(comment.remove(at(5)));
      expect(
        (await comments.page({ kind: 'collections', targetId: TARGET, limit: 10 })).comments,
      ).toEqual([]);
      expect((await comments.findById(commentId(1)))?.isDeleted).toBe(true);
    });
  });

  describe(`LikeRepository (${name})`, () => {
    let likes: LikeRepository;
    const target = { kind: 'collections', id: TARGET } as const;

    beforeEach(async () => {
      ({ likes } = await setup());
    });

    it('cuenta un me gusta por persona y es idempotente', async () => {
      await likes.add(SOCIAL_ADA, target, at(0));
      await likes.add(SOCIAL_ADA, target, at(1));
      await likes.add(SOCIAL_BOB, target, at(2));
      expect(await likes.count(target)).toBe(2);
      expect(await likes.has(SOCIAL_ADA, target)).toBe(true);
      expect(await likes.has(SOCIAL_ADA, { kind: 'items', id: TARGET })).toBe(false);
    });

    it('quitarlo es idempotente y no toca los de otras personas', async () => {
      await likes.add(SOCIAL_ADA, target, at(0));
      await likes.add(SOCIAL_BOB, target, at(0));
      await likes.remove(SOCIAL_ADA, target);
      await likes.remove(SOCIAL_ADA, target);
      expect(await likes.has(SOCIAL_ADA, target)).toBe(false);
      expect(await likes.count(target)).toBe(1);
    });
  });

  describe(`RatingRepository (${name})`, () => {
    let ratings: RatingRepository;
    const target = { kind: 'items', id: TARGET } as const;

    beforeEach(async () => {
      ({ ratings } = await setup());
    });

    it('un voto por persona y dimensión: votar otra vez lo cambia', async () => {
      await ratings.upsert(SOCIAL_ADA, target, 'appeal', 2, at(0));
      await ratings.upsert(SOCIAL_ADA, target, 'appeal', 5, at(1));
      await ratings.upsert(SOCIAL_ADA, target, 'rarity', 3, at(1));
      expect(
        (await ratings.mine(SOCIAL_ADA, target)).sort((a, b) =>
          a.dimension.localeCompare(b.dimension),
        ),
      ).toEqual([
        { dimension: 'appeal', value: 5 },
        { dimension: 'rarity', value: 3 },
      ]);
      expect(await ratings.mine(SOCIAL_BOB, target)).toEqual([]);
    });

    it('cuenta en cuántos destinos distintos ha votado una persona', async () => {
      const other = { kind: 'collections', id: TARGET } as const;
      expect(await ratings.countTargetsRatedBy(SOCIAL_ADA)).toBe(0);
      await ratings.upsert(SOCIAL_ADA, target, 'appeal', 2, at(0));
      await ratings.upsert(SOCIAL_ADA, target, 'rarity', 3, at(0));
      await ratings.upsert(SOCIAL_ADA, other, 'curation', 4, at(0));
      await ratings.upsert(SOCIAL_BOB, target, 'appeal', 4, at(0));
      expect(await ratings.countTargetsRatedBy(SOCIAL_ADA)).toBe(2);
      expect(await ratings.countTargetsRatedBy(SOCIAL_BOB)).toBe(1);
    });

    it('agrega por dimensión: mediana exacta, también con un número par de votos', async () => {
      await ratings.upsert(SOCIAL_ADA, target, 'appeal', 1, at(0));
      await ratings.upsert(SOCIAL_BOB, target, 'appeal', 4, at(0));
      await ratings.upsert(SOCIAL_ADA, target, 'rarity', 5, at(0));
      const found = (await ratings.aggregates(target)).sort((a, b) =>
        a.dimension.localeCompare(b.dimension),
      );
      expect(found).toEqual([
        { dimension: 'appeal', votes: 2, median: 2.5 },
        { dimension: 'rarity', votes: 1, median: 5 },
      ]);
    });

    it('quitar un voto es idempotente y no toca otros destinos ni votos', async () => {
      await ratings.upsert(SOCIAL_ADA, target, 'appeal', 4, at(0));
      await ratings.upsert(SOCIAL_BOB, target, 'appeal', 2, at(0));
      await ratings.upsert(SOCIAL_ADA, { kind: 'collections', id: TARGET }, 'curation', 5, at(0));
      await ratings.remove(SOCIAL_ADA, target, 'appeal');
      await ratings.remove(SOCIAL_ADA, target, 'appeal');
      expect(await ratings.aggregates(target)).toEqual([
        { dimension: 'appeal', votes: 1, median: 2 },
      ]);
      expect(await ratings.aggregates({ kind: 'collections', id: TARGET })).toHaveLength(1);
    });
  });
}
