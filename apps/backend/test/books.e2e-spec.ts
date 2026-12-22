import {
  catalogEntrySchema,
  collectionSchema,
  itemPageSchema,
  itemSchema,
  workSearchResultSchema,
} from '@gestocolecciones/contracts';
import {
  BUENOS_PRESAGIOS,
  SOMBRA_BOOKET,
  SOMBRA_PLANETA,
} from '../src/modules/metadata/testing/book.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

/** Colecciones de libros (ADR 086) con el proveedor simulado: nunca se llama a Open Library. */
describe('Colecciones de libros (e2e)', () => {
  let t: TestApp;
  let ada: { authorization: string };
  let bob: { authorization: string };
  let collectionId: string;

  const send = (
    method: 'GET' | 'POST',
    url: string,
    { payload, headers = ada }: { payload?: object; headers?: { authorization: string } } = {},
  ) =>
    t.app.inject({
      method,
      url: `/api/v1${url}`,
      headers,
      ...(payload ? { payload } : {}),
    });

  const addBook = (externalId: string | null) =>
    send('POST', `/collections/${collectionId}/items`, {
      payload: {
        kind: 'book',
        title: 'Un libro',
        attributes: { format: 'hardcover', signed: true, readStatus: 'read' },
        condition: { grade: 'very_good', components: [{ component: 'spine', grade: 'good' }] },
        ...(externalId ? { metadata: { provider: 'openlibrary', externalId } } : {}),
      },
    });

  const search = async (text: string) => {
    const res = await send('GET', `/metadata/types/books/search?text=${encodeURIComponent(text)}`);
    return workSearchResultSchema.parse(res.json());
  };

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000001',
      email: 'ada@example.com',
    });
    bob = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000002',
      email: 'bob@example.com',
    });
    const created = await send('POST', '/collections', {
      payload: { typeId: 'books', name: 'Biblioteca' },
    });
    collectionId = collectionSchema.parse(created.json()).id;
  });

  afterEach(async () => {
    await t.close();
  });

  it('el ISBN de un libro ya catalogado se responde sin preguntar fuera', async () => {
    const before = await search('978-84-08-16343-5');
    expect((await addBook(SOMBRA_BOOKET.externalId)).statusCode).toBe(201);
    const calls = t.books.calls.length;

    const after = await search('8408163434');

    expect(before.source).toBe('provider');
    expect(after.source).toBe('catalog');
    expect(after.items).toEqual(before.items);
    expect(t.books.calls).toHaveLength(calls);
  });

  it('tener una edición no esconde las demás al buscar por título', async () => {
    await addBook(SOMBRA_BOOKET.externalId);

    const found = await search('la sombra del viento');

    expect(found.source).toBe('provider');
    expect(found.items.map((item) => item.subtitle)).toEqual([
      'Carlos Ruiz Zafón · Booket',
      'Carlos Ruiz Zafón · Planeta',
    ]);
  });

  it('da de alta el libro con la ficha de su edición', async () => {
    const res = await addBook(BUENOS_PRESAGIOS.externalId);

    expect(res.statusCode).toBe(201);
    const item = itemSchema.parse(res.json());
    expect(item).toMatchObject({ source: 'openlibrary', attributes: { signed: true } });
    const entry = await send('GET', `/catalog/entries/${item.catalogEntryId ?? ''}`);
    expect(catalogEntrySchema.parse(entry.json()).facts).toEqual({
      authors: ['Terry Pratchett', 'Neil Gaiman'],
      publisher: 'Minotauro',
      releaseYear: 2019,
      isbn13: '9788445006917',
      pageCount: 592,
      language: 'es',
    });
  });

  it('agrupa por el primer autor y por año; nadie más la ve', async () => {
    for (const { externalId } of [SOMBRA_BOOKET, SOMBRA_PLANETA, BUENOS_PRESAGIOS]) {
      await addBook(externalId);
    }
    await addBook(null);

    const url = `/collections/${collectionId}/items?group=authors`;
    const page = itemPageSchema.parse((await send('GET', url)).json());

    expect(page.groups).toEqual([
      { key: 'Carlos Ruiz Zafón', count: 2 },
      { key: 'Terry Pratchett', count: 1 },
      { key: 'none', count: 1 },
    ]);
    expect(page.items.map((item) => item.work?.subtitle ?? null)).toContain(
      'Terry Pratchett, Neil Gaiman · Minotauro',
    );
    const years = await send('GET', `/collections/${collectionId}/items?group=releaseYear`);
    expect(itemPageSchema.parse(years.json()).groups.map(({ key }) => key)).toEqual([
      '2019',
      '2016',
      '2001',
      'none',
    ]);
    expect((await send('GET', url, { headers: bob })).statusCode).toBe(404);
  });
});
