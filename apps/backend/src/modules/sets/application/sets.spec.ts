import { describe, expect, it } from 'vitest';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import type { Holding } from '../domain/collection-set.js';
import { InMemorySetRepository } from '../testing/in-memory-set-repository.js';
import type { Holdings } from './ports/ports.js';
import {
  CreateSet,
  DeleteSet,
  GetSet,
  HasCompletedSet,
  ListSets,
  UpdateSet,
} from './set-use-cases.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const COLLECTION = '00000000-0000-7000-8000-0000000000c1';

function fixture(initial: Holding[] = []) {
  const sets = new InMemorySetRepository();
  const owned: Holding[] = [...initial];
  /** Solo ADA tiene la colección COLLECTION. */
  const holdings: Holdings = {
    ownedIn: (userId, collectionId) =>
      Promise.resolve(userId === ADA && collectionId === COLLECTION ? owned : null),
  };
  return {
    owned,
    sets,
    create: new CreateSet(sets, holdings, new SequentialIdGenerator('s'), new FixedClock()),
    update: new UpdateSet(sets, holdings),
    get: new GetSet(sets, holdings),
    list: new ListSets(sets, holdings),
    remove: new DeleteSet(sets),
    completed: new HasCompletedSet(sets, holdings),
  };
}

const zelda = {
  userId: ADA,
  collectionId: COLLECTION,
  name: 'Zelda',
  entries: [{ title: 'Ocarina of Time' }, { title: 'Majora' }],
};

describe('sets', () => {
  it('crea un set y calcula el progreso con lo que hay en la colección', async () => {
    const f = fixture([{ title: 'Ocarina of Time', catalogEntryId: null }]);
    const r = await f.create.execute(zelda);
    expect(r.ok && r.value.progress).toEqual({ total: 2, owned: 1, percent: 50 });
    expect(r.ok && r.value.entries.map((e) => e.owned)).toEqual([true, false]);
  });

  it('el progreso sube al conseguir lo que faltaba', async () => {
    const f = fixture();
    const created = await f.create.execute(zelda);
    if (!created.ok) throw new Error('setup');
    f.owned.push({ title: 'Majora', catalogEntryId: null });
    const got = await f.get.execute({ userId: ADA, setId: created.value.set.id });
    expect(got.ok && got.value.progress.owned).toBe(1);
    const listed = await f.list.execute({ userId: ADA });
    expect(listed.map((v) => v.progress.percent)).toEqual([50]);
  });

  it('sabe si la persona tiene algún set completo', async () => {
    const f = fixture([{ title: 'Ocarina of Time', catalogEntryId: null }]);
    expect(await f.completed.execute({ userId: ADA })).toBe(false);
    await f.create.execute(zelda);
    expect(await f.completed.execute({ userId: ADA })).toBe(false);
    f.owned.push({ title: 'Majora', catalogEntryId: null });
    expect(await f.completed.execute({ userId: ADA })).toBe(true);
    expect(await f.completed.execute({ userId: BOB })).toBe(false);
  });

  it('no crea sets en colecciones ajenas o inexistentes', async () => {
    const f = fixture();
    const foreign = await f.create.execute({ ...zelda, userId: BOB });
    expect(!foreign.ok && foreign.error.code).toBe('collection_not_found');
  });

  it('valida los datos y limita los sets por persona', async () => {
    const f = fixture();
    expect((await f.create.execute({ ...zelda, name: ' ' })).ok).toBe(false);
    for (let i = 0; i < 50; i++) {
      expect((await f.create.execute({ ...zelda, name: `S${String(i)}` })).ok).toBe(true);
    }
    const over = await f.create.execute(zelda);
    expect(!over.ok && over.error.code).toBe('too_many_sets');
  });

  it('sustituye, y no deja tocar ni ver sets ajenos', async () => {
    const f = fixture();
    const created = await f.create.execute(zelda);
    if (!created.ok) throw new Error('setup');
    const id = created.value.set.id;
    const changed = await f.update.execute({
      userId: ADA,
      setId: id,
      name: 'Mario',
      entries: [{ title: 'Odyssey' }],
    });
    expect(changed.ok && changed.value.set.toProps().name).toBe('Mario');
    expect((await f.update.execute({ userId: ADA, setId: id, name: '', entries: [] })).ok).toBe(
      false,
    );
    const stranger = await f.update.execute({ userId: BOB, setId: id, name: 'X', entries: [] });
    expect(!stranger.ok && stranger.error.code).toBe('set_not_found');
    expect((await f.get.execute({ userId: BOB, setId: id })).ok).toBe(false);
    expect((await f.remove.execute({ userId: BOB, setId: id })).ok).toBe(false);
    expect((await f.remove.execute({ userId: ADA, setId: id })).ok).toBe(true);
    expect((await f.remove.execute({ userId: ADA, setId: id })).ok).toBe(false);
  });
});
