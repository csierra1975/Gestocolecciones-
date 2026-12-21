import { aCollection } from '../testing/collection.builder.js';
import { Collection } from './collection.js';

const now = new Date('2026-05-01T10:00:00.000Z');
const later = new Date('2026-05-02T10:00:00.000Z');

const create = (overrides: Partial<Parameters<typeof Collection.create>[0]> = {}) =>
  Collection.create({
    id: 'c1',
    ownerId: 'u1',
    typeId: 'videogames',
    typeVersion: 1,
    name: '  Mis juegos ',
    now,
    ...overrides,
  });

describe('Collection', () => {
  it('nace con versión 1, euros por defecto y el nombre normalizado', () => {
    const result = create();
    expect(result.ok && result.value.toProps()).toEqual({
      id: 'c1',
      ownerId: 'u1',
      typeId: 'videogames',
      typeVersion: 1,
      name: 'Mis juegos',
      description: null,
      currency: 'EUR',
      customFields: [],
      visibility: 'private',
      shareId: 'c1',
      publishedAt: null,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });
  });

  it('valida nombre, descripción y moneda a la vez', () => {
    const result = create({ name: ' ', description: 'x'.repeat(2001), currency: 'EURO' });
    expect(!result.ok && result.error.issues).toEqual([
      { path: 'name', code: 'required' },
      { path: 'description', code: 'too_long' },
      { path: 'currency', code: 'invalid_currency' },
    ]);
    const long = create({ name: 'x'.repeat(101) });
    expect(!long.ok && long.error.issues).toEqual([{ path: 'name', code: 'too_long' }]);
  });

  it('una descripción vacía se guarda como null', () => {
    const result = create({ description: '   ', currency: 'USD' });
    expect(result.ok && [result.value.description, result.value.currency]).toEqual([null, 'USD']);
  });

  it('edita solo lo indicado e incrementa la versión', () => {
    const original = create({ description: 'Retro' });
    if (!original.ok) throw new Error('setup');
    const edited = original.value.edit({ name: 'Retro PAL' }, later);
    expect(edited.ok && edited.value.toProps()).toMatchObject({
      name: 'Retro PAL',
      description: 'Retro',
      currency: 'EUR',
      version: 2,
      createdAt: now,
      updatedAt: later,
    });
    const cleared = original.value.edit({ description: null, currency: 'JPY' }, later);
    expect(cleared.ok && [cleared.value.description, cleared.value.currency]).toEqual([
      null,
      'JPY',
    ]);
  });

  it('cambia la visibilidad y recuerda cuándo se publicó por primera vez', () => {
    const original = create();
    if (!original.ok) throw new Error('fixture');
    expect(original.value.isSharedAs('c1')).toBe(false);

    const unlisted = original.value.edit({ visibility: 'unlisted' }, later);
    expect(unlisted.ok && [unlisted.value.isSharedAs('c1'), unlisted.value.publishedAt]).toEqual([
      true,
      null,
    ]);
    if (!unlisted.ok) throw new Error('fixture');

    const published = unlisted.value.edit({ visibility: 'public' }, later);
    if (!published.ok) throw new Error('fixture');
    expect([published.value.visibility, published.value.publishedAt]).toEqual(['public', later]);

    const muchLater = new Date(later.getTime() + 60_000);
    const hidden = published.value.edit({ visibility: 'private' }, muchLater);
    if (!hidden.ok) throw new Error('fixture');
    const again = hidden.value.edit({ visibility: 'public' }, muchLater);
    expect(again.ok && again.value.publishedAt).toEqual(later);
  });

  it('rechaza una visibilidad desconocida', () => {
    const original = create();
    if (!original.ok) throw new Error('fixture');
    const edited = original.value.edit({ visibility: 'friends' }, later);
    expect(!edited.ok && edited.error.issues).toEqual([
      { path: 'visibility', code: 'invalid_value' },
    ]);
  });

  it('no aplica una edición inválida', () => {
    const original = create();
    if (!original.ok) throw new Error('setup');
    const edited = original.value.edit({ name: '' }, later);
    expect(edited.ok).toBe(false);
    expect(original.value.isOwnedBy('u1')).toBe(true);
    expect(original.value.isOwnedBy('u2')).toBe(false);
  });

  describe('enlace secreto', () => {
    const withLink = (visibility: 'private' | 'unlisted' | 'public') =>
      aCollection().withId('c1').withShareId('s1').withVisibility(visibility).build();

    it('da acceso solo por el enlace vigente, y por el id si es pública', () => {
      const access = (c: Collection) => [c.isSharedAs('c1'), c.isSharedAs('s1'), c.publicRef];
      expect(access(withLink('private'))).toEqual([false, false, 's1']);
      expect(access(withLink('unlisted'))).toEqual([false, true, 's1']);
      expect(access(withLink('public'))).toEqual([true, true, 'c1']);
    });

    it('al cambiarlo, el anterior deja de valer y sube la versión', () => {
      const now = new Date('2026-07-01T00:00:00.000Z');
      const renewed = withLink('unlisted').renewShareLink('s2', now);
      if (!renewed.ok) throw new Error('setup');
      expect([renewed.value.isSharedAs('s1'), renewed.value.isSharedAs('s2')]).toEqual([
        false,
        true,
      ]);
      expect([renewed.value.version, renewed.value.updatedAt]).toEqual([2, now]);
    });

    it('no se cambia en una colección pública: se ve igual por su id', () => {
      const result = withLink('public').renewShareLink('s2', new Date());
      expect(!result.ok && result.error.code).toBe('collection_is_public');
    });
  });
});
