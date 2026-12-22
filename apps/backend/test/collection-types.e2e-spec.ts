import { readFileSync } from 'node:fs';
import {
  collectionTypeListSchema,
  collectionTypeSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Tipos de colección (e2e)', () => {
  let t: TestApp;
  let headers: { authorization: string };

  beforeAll(async () => {
    t = await createTestApp();
    headers = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000001',
      email: 'ada@example.com',
    });
  });

  afterAll(async () => {
    await t.close();
  });

  it('es público: las vistas públicas lo usan sin cuenta', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/v1/collection-types' });
    expect(res.statusCode).toBe(200);
  });

  it('lista los tipos con sus clases de ítem', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/v1/collection-types', headers });
    expect(res.statusCode).toBe(200);
    const body = collectionTypeListSchema.parse(res.json());
    expect(body.items.map((type) => type.id)).toEqual([
      'videogames',
      'movies',
      'pokemon_cards',
      'magic_cards',
      'books',
      'boardgames',
    ]);
  });

  it('expone el esquema del tipo Videojuegos', async () => {
    const res = await t.app.inject({
      method: 'GET',
      url: '/api/v1/collection-types/videogames',
      headers,
    });
    expect(res.statusCode).toBe(200);
    const type = collectionTypeSchema.parse(res.json());
    expect(type.kinds.map((kind) => kind.kind)).toEqual(['game', 'hardware', 'accessory']);
    const game = type.kinds[0];
    expect(game?.fields.find((f) => f.key === 'format')).toEqual({
      key: 'format',
      labelKey: 'collectionTypes.videogames.fields.format',
      dataType: 'select',
      required: true,
      options: [
        { value: 'physical', labelKey: 'collectionTypes.videogames.options.format.physical' },
        { value: 'digital', labelKey: 'collectionTypes.videogames.options.format.digital' },
      ],
    });
  });

  it('coincide con el esquema que usan los tests del frontend', async () => {
    // Si cambia el tipo, regenera apps/frontend/src/app/shared/testing/videogames-type.json.
    const fixture: unknown = JSON.parse(
      readFileSync(
        new URL('../../frontend/src/app/shared/testing/videogames-type.json', import.meta.url),
        'utf8',
      ),
    );
    const res = await t.app.inject({
      method: 'GET',
      url: '/api/v1/collection-types/videogames',
      headers,
    });
    expect(res.json()).toEqual(fixture);
  });

  it('el tipo Películas coincide con el esquema que usan los tests del frontend', async () => {
    // Si cambia el tipo, regenera apps/frontend/src/app/shared/testing/movies-type.json.
    const fixture: unknown = JSON.parse(
      readFileSync(
        new URL('../../frontend/src/app/shared/testing/movies-type.json', import.meta.url),
        'utf8',
      ),
    );
    const res = await t.app.inject({
      method: 'GET',
      url: '/api/v1/collection-types/movies',
      headers,
    });
    expect(res.json()).toEqual(fixture);
  });

  it('el tipo Cartas Pokémon coincide con el esquema que usan los tests del frontend', async () => {
    // Si cambia el tipo, regenera apps/frontend/src/app/shared/testing/pokemon-cards-type.json.
    const fixture: unknown = JSON.parse(
      readFileSync(
        new URL('../../frontend/src/app/shared/testing/pokemon-cards-type.json', import.meta.url),
        'utf8',
      ),
    );
    const res = await t.app.inject({
      method: 'GET',
      url: '/api/v1/collection-types/pokemon_cards',
      headers,
    });
    expect(res.json()).toEqual(fixture);
  });

  it('el tipo Juegos de mesa coincide con el esquema que usan los tests del frontend', async () => {
    // Si cambia el tipo, regenera apps/frontend/src/app/shared/testing/boardgames-type.json.
    const fixture: unknown = JSON.parse(
      readFileSync(
        new URL('../../frontend/src/app/shared/testing/boardgames-type.json', import.meta.url),
        'utf8',
      ),
    );
    const res = await t.app.inject({
      method: 'GET',
      url: '/api/v1/collection-types/boardgames',
      headers,
    });
    expect(res.json()).toEqual(fixture);
  });

  it('responde 404 con un código estable para un tipo desconocido', async () => {
    const res = await t.app.inject({
      method: 'GET',
      url: '/api/v1/collection-types/tipo_inexistente',
      headers,
    });
    expect(res.statusCode).toBe(404);
    expect(problemDetailsSchema.parse(res.json()).code).toBe('collection_type_not_found');
  });
});
