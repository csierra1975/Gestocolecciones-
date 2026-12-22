import { describe, expect, it } from 'vitest';
import type { CollectionTypeDefinition } from './collection-type-definition.js';
import { findKind } from './collection-type-definition.js';
import { MOVIES_TYPE } from './definitions/movies.js';
import { VIDEOGAMES_TYPE } from './definitions/videogames.js';
import { TypeRegistry } from './type-registry.js';

const NO_CONDITION = { components: [], defects: [] };

const minimal = (overrides: Partial<CollectionTypeDefinition> = {}): CollectionTypeDefinition => ({
  id: 'books',
  version: 1,
  labelKey: 'collectionTypes.books.label',
  kinds: [
    {
      kind: 'book',
      labelKey: 'collectionTypes.books.kinds.book',
      fields: [{ key: 'isbn', labelKey: 'isbn', dataType: 'text', required: false }],
      condition: NO_CONDITION,
    },
  ],
  ...overrides,
});

describe('TypeRegistry', () => {
  it('registra tipos y los encuentra por id', () => {
    const registry = new TypeRegistry().register(VIDEOGAMES_TYPE).register(minimal());
    expect(registry.find('videogames')).toBe(VIDEOGAMES_TYPE);
    expect(registry.list().map((t) => t.id)).toEqual(['videogames', 'books']);
    expect(registry.find('movies')).toBeUndefined();
  });

  it('rechaza un tipo duplicado', () => {
    const registry = new TypeRegistry().register(minimal());
    expect(() => registry.register(minimal())).toThrow(/duplicado/);
  });

  it.each([
    ['id', minimal({ id: 'Bad-Id' })],
    ['version', minimal({ version: 0 })],
    ['sin clases', minimal({ kinds: [] })],
    [
      'repetido',
      minimal({
        kinds: [
          { kind: 'book', labelKey: 'a', fields: [], condition: NO_CONDITION },
          { kind: 'book', labelKey: 'b', fields: [], condition: NO_CONDITION },
        ],
      }),
    ],
    [
      'sin opciones',
      minimal({
        kinds: [
          {
            kind: 'book',
            labelKey: 'a',
            condition: NO_CONDITION,
            fields: [{ key: 'cover', labelKey: 'c', dataType: 'select', required: false }],
          },
        ],
      }),
    ],
    [
      'con opciones',
      minimal({
        kinds: [
          {
            kind: 'book',
            labelKey: 'a',
            condition: NO_CONDITION,
            fields: [
              {
                key: 'isbn',
                labelKey: 'c',
                dataType: 'text',
                required: false,
                options: [{ value: 'x', labelKey: 'x' }],
              },
            ],
          },
        ],
      }),
    ],
    [
      'box repetido',
      minimal({
        kinds: [
          {
            kind: 'book',
            labelKey: 'a',
            fields: [],
            condition: {
              components: [
                { value: 'box', labelKey: 'x' },
                { value: 'box', labelKey: 'y' },
              ],
              defects: [],
            },
          },
        ],
      }),
    ],
    ['obra de la clase game', minimal({ work: { ...MOVIES_TYPE.work!, kind: 'game' } })],
    [
      'subtítulo con setName',
      minimal({ work: { ...MOVIES_TYPE.work!, kind: 'book', subtitleFacts: ['setName'] } }),
    ],
    ['id', minimal({ id: 'Videojuegos' })],
    ['id', minimal({ id: 'video-juegos' })],
    [
      'clase 9books',
      minimal({ kinds: [{ kind: '9books', labelKey: 'a', condition: NO_CONDITION, fields: [] }] }),
    ],
  ])('rechaza una definición incoherente (%s)', (reason, definition) => {
    expect(() => new TypeRegistry().register(definition)).toThrow(reason);
  });
});

describe('tipo Videojuegos', () => {
  it('define juego, hardware y accesorio con la plataforma obligatoria y promovida', () => {
    expect(VIDEOGAMES_TYPE.kinds.map((k) => k.kind)).toEqual(['game', 'hardware', 'accessory']);
    for (const kind of VIDEOGAMES_TYPE.kinds) {
      expect(kind.fields[0]).toMatchObject({ key: 'platform', required: true, promoted: true });
    }
  });

  it('encuentra una clase de ítem del tipo', () => {
    expect(findKind(VIDEOGAMES_TYPE, 'game')?.labelKey).toBe(
      'collectionTypes.videogames.kinds.game',
    );
    expect(findKind(VIDEOGAMES_TYPE, 'book')).toBeUndefined();
  });
});

describe('tipo Películas', () => {
  it('se registra junto a Videojuegos sin tocar el núcleo', () => {
    const registry = new TypeRegistry().register(VIDEOGAMES_TYPE).register(MOVIES_TYPE);

    expect(registry.list().map((t) => t.id)).toEqual(['videogames', 'movies']);
  });

  it('define la clase Película sin plataforma y con el formato obligatorio', () => {
    const movie = findKind(MOVIES_TYPE, 'movie');

    expect(MOVIES_TYPE.kinds.map((k) => k.kind)).toEqual(['movie']);
    expect(movie?.fields.some((f) => f.dataType === 'platform')).toBe(false);
    expect(movie?.fields.find((f) => f.key === 'format')).toMatchObject({
      dataType: 'select',
      required: true,
      labelKey: 'collectionTypes.movies.fields.format',
    });
  });
});
