import { describe, expect, it } from 'vitest';
import { CollectionSet, normalizeTitle, type SaveSetProps } from './collection-set.js';

const NOW = new Date('2026-06-10T10:00:00.000Z');
const CARD = '00000000-0000-7000-8000-00000000e001';

const make = (input: SaveSetProps) =>
  CollectionSet.create({ id: 's1', ownerId: 'o1', collectionId: 'c1', now: NOW, ...input });

const issues = (input: SaveSetProps) => {
  const r = make(input);
  return r.ok ? [] : r.error.issues;
};

describe('CollectionSet', () => {
  it('crea un set limpiando nombre y títulos', () => {
    const r = make({ name: '  Saga   Zelda ', entries: [{ title: ' Ocarina  of Time ' }] });
    expect(r.ok && r.value.toProps()).toMatchObject({
      name: 'Saga Zelda',
      entries: [{ title: 'Ocarina of Time', catalogEntryId: null }],
    });
  });

  it('rechaza nombre vacío, largo o con enlaces', () => {
    expect(issues({ name: ' ', entries: [] })).toEqual([{ path: 'name', code: 'required' }]);
    expect(issues({ name: 'a'.repeat(81), entries: [] })).toEqual([
      { path: 'name', code: 'too_long' },
    ]);
    expect(issues({ name: 'ver www.x.es', entries: [] })).toEqual([
      { path: 'name', code: 'links_not_allowed' },
    ]);
  });

  it('rechaza entradas vacías, largas, con enlaces o repetidas, y demasiadas', () => {
    expect(
      issues({
        name: 'S',
        entries: [
          { title: '' },
          { title: 'a'.repeat(121) },
          { title: 'http://x.es' },
          { title: 'Zelda' },
          { title: 'zelda!' },
        ],
      }),
    ).toEqual([
      { path: 'entries.0.title', code: 'required' },
      { path: 'entries.1.title', code: 'too_long' },
      { path: 'entries.2.title', code: 'links_not_allowed' },
      { path: 'entries.4.title', code: 'duplicate' },
    ]);
    const many = Array.from({ length: 1001 }, (_, i) => ({ title: `Juego ${String(i)}` }));
    expect(issues({ name: 'S', entries: many })).toEqual([{ path: 'entries', code: 'too_many' }]);
  });

  it('calcula el progreso por ficha de catálogo o por título normalizado', () => {
    const r = make({
      name: 'Zelda',
      entries: [
        { title: 'Ocarina of Time' },
        { title: 'Majora’s Mask', catalogEntryId: CARD },
        { title: 'Wind Waker' },
        { title: 'Twilight Princess' },
      ],
    });
    if (!r.ok) throw new Error('setup');
    const { entries, progress } = r.value.progressAgainst([
      { title: 'ocarina of time!', catalogEntryId: null },
      { title: 'Otro título', catalogEntryId: CARD },
      { title: 'Skyward Sword', catalogEntryId: null },
    ]);
    expect(entries.map((e) => e.owned)).toEqual([true, true, false, false]);
    expect(progress).toEqual({ total: 4, owned: 2, percent: 50 });
  });

  it('con cartas, el título solo no basta para una entrada con ficha', () => {
    const r = make({
      name: '151',
      entries: [
        { title: 'Pikachu (151)', catalogEntryId: CARD },
        { title: 'Pikachu' },
        { title: 'Pikachu 151 025' },
        { title: 'Pikachu 151 173' },
      ],
    });
    if (!r.ok) throw new Error('setup');
    const { entries } = r.value.progressAgainst([
      { title: 'Pikachu', catalogEntryId: null, subtitle: '151 · 025', ambiguousTitle: true },
      { title: 'Pikachu (151)', catalogEntryId: null, ambiguousTitle: true },
    ]);
    expect(entries.map((e) => e.owned)).toEqual([false, true, true, false]);
  });

  it('un set vacío tiene progreso 0, y sustituir cambia la lista pero no la colección', () => {
    const r = make({ name: 'Vacío', entries: [] });
    if (!r.ok) throw new Error('setup');
    expect(r.value.progressAgainst([]).progress).toEqual({ total: 0, owned: 0, percent: 0 });
    const replaced = r.value.replace({ name: 'Nuevo', entries: [{ title: 'A' }] });
    expect(replaced.ok && replaced.value.toProps()).toMatchObject({
      name: 'Nuevo',
      collectionId: 'c1',
      entries: [{ title: 'A' }],
    });
    expect(r.value.replace({ name: '', entries: [] }).ok).toBe(false);
  });

  it('normaliza tildes, mayúsculas y signos', () => {
    expect(normalizeTitle('  ¡Pokémon: Edición ROJA! ')).toBe('pokemon edicion roja');
  });
});
