import {
  collectionSchema,
  itemPageSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { PS2, SWITCH } from '../src/modules/catalog/testing/platform.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Listado de ítems (e2e)', () => {
  let t: TestApp;
  let ada: { authorization: string };
  let itemsUrl: string;

  beforeAll(async () => {
    t = await createTestApp();
    ada = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000001',
      email: 'ada@example.com',
    });
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/collections',
      headers: ada,
      payload: { typeId: 'videogames', name: 'Retro' },
    });
    itemsUrl = `/api/v1/collections/${collectionSchema.parse(res.json()).id}/items`;
    const seeds = [
      {
        title: 'Final Fantasy X',
        attributes: { platform: PS2.id, format: 'physical', region: 'pal' },
      },
      {
        title: 'Ico',
        status: 'sold',
        attributes: { platform: PS2.id, format: 'physical', region: 'ntsc_j' },
      },
      { title: 'Pokémon Escudo', attributes: { platform: SWITCH.id, format: 'digital' } },
      { title: 'Zelda', attributes: { platform: SWITCH.id, format: 'physical', region: 'pal' } },
    ];
    for (const [i, seed] of seeds.entries()) {
      t.clock.advance(1000 * (i + 1));
      await t.app.inject({
        method: 'POST',
        url: itemsUrl,
        headers: ada,
        payload: { kind: 'game', ...seed },
      });
    }
  });

  afterAll(async () => {
    await t.close();
  });

  const list = async (query: string) => {
    const res = await t.app.inject({ method: 'GET', url: `${itemsUrl}?${query}`, headers: ada });
    return { res, page: res.statusCode === 200 ? itemPageSchema.parse(res.json()) : null };
  };
  const titles = async (query: string) => (await list(query)).page?.items.map((i) => i.title);

  it('por defecto, del más reciente al más antiguo', async () => {
    expect(await titles('')).toEqual(['Zelda', 'Pokémon Escudo', 'Ico', 'Final Fantasy X']);
  });

  it('combina filtros por plataforma, estado, texto sin acentos y atributos', async () => {
    expect(await titles(`platform=${SWITCH.id}`)).toEqual(['Zelda', 'Pokémon Escudo']);
    expect(await titles('status=sold')).toEqual(['Ico']);
    expect(await titles('q=pokemon')).toEqual(['Pokémon Escudo']);
    expect(await titles('attr.region=pal&kind=game')).toEqual(['Zelda', 'Final Fantasy X']);
    expect(await titles(`attr.region=pal&platform=${PS2.id}`)).toEqual(['Final Fantasy X']);
  });

  it('ordena por título y pagina con un cursor opaco', async () => {
    const first = await list('sort=title&order=asc&limit=3');
    expect(first.page?.items.map((i) => i.title)).toEqual([
      'Final Fantasy X',
      'Ico',
      'Pokémon Escudo',
    ]);
    const cursor = first.page?.nextCursor ?? '';
    expect(cursor).not.toBe('');
    const second = await list(`sort=title&order=asc&limit=3&cursor=${cursor}`);
    expect(second.page?.items.map((i) => i.title)).toEqual(['Zelda']);
    expect(second.page?.nextCursor).toBeNull();
  });

  it('rechaza claves de atributos fuera del esquema, parámetros desconocidos y cursores manipulados', async () => {
    const unknown = await list('attr.price=1');
    expect(unknown.res.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(unknown.res.json()).errors).toEqual([
      { path: 'attr.price', code: 'unknown_field' },
    ]);
    expect((await list('ownerId=00000000-0000-7000-8000-000000000002')).res.statusCode).toBe(400);
    expect((await list('limit=1000')).res.statusCode).toBe(400);
    const cursor = await list('cursor=bWFsbw');
    expect(problemDetailsSchema.parse(cursor.res.json()).errors?.[0]?.code).toBe('invalid_cursor');
    const tooMany = await list(
      Array.from({ length: 11 }, (_, i) => `attr.k${String(i)}=1`).join('&'),
    );
    expect(tooMany.res.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(tooMany.res.json()).errors).toEqual([
      { path: 'query', code: 'too_many_filters' },
    ]);
  });

  it('filtra por campos propios con el prefijo cf. y sus claves generadas', async () => {
    const collectionUrl = itemsUrl.replace(/\/items$/, '');
    const fields = await t.app.inject({
      method: 'PUT',
      url: `${collectionUrl}/custom-fields`,
      headers: { ...ada, 'if-match': 'W/"1"' },
      payload: {
        fields: [
          {
            label: 'Balda',
            dataType: 'select',
            options: [{ label: 'Arriba' }, { label: 'Abajo' }],
          },
        ],
      },
    });
    const field = collectionSchema.parse(fields.json()).customFields[0];
    const top = field?.options?.[0]?.value ?? '';
    const created = await t.app.inject({
      method: 'POST',
      url: itemsUrl,
      headers: ada,
      payload: {
        kind: 'game',
        title: 'Okami',
        attributes: { platform: PS2.id, format: 'physical' },
        customValues: { [field?.key ?? '']: top },
      },
    });
    expect(created.statusCode).toBe(201);

    expect(await titles(`cf.${field?.key ?? ''}=${top}`)).toEqual(['Okami']);
    const invalid = await list(`cf.${field?.key ?? ''}=o_zzzzzzzz&cf.region=pal`);
    expect(invalid.res.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(invalid.res.json()).errors).toEqual([
      { path: `cf.${field?.key ?? ''}`, code: 'invalid_value' },
      { path: 'cf.region', code: 'unknown_field' },
    ]);
  });

  it('agrupa por plataforma con todos los grupos en cada página', async () => {
    const first = await list('group=platform&sort=title&order=asc&limit=3&kind=game');
    expect(first.page?.groups.map((g) => g.key)).toEqual([SWITCH.id, PS2.id]);
    expect(first.page?.items.map((i) => [i.title, i.group])).toEqual([
      ['Pokémon Escudo', SWITCH.id],
      ['Zelda', SWITCH.id],
      ['Final Fantasy X', PS2.id],
    ]);
    const cursor = first.page?.nextCursor ?? '';
    expect(
      (await titles(`group=platform&sort=title&order=asc&limit=3&kind=game&cursor=${cursor}`))?.[0],
    ).toBe('Ico');
    expect((await list('group=barcode')).res.statusCode).toBe(400);
    // Un cursor de otro orden no vale para este.
    const plain = await list('limit=1');
    const reused = await list(`group=status&cursor=${plain.page?.nextCursor ?? ''}`);
    expect(reused.res.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(reused.res.json()).errors).toEqual([
      { path: 'cursor', code: 'invalid_cursor' },
    ]);
  });

  it('aislamiento: otro usuario no puede listar mi colección', async () => {
    const bob = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000002',
      email: 'bob@example.com',
    });
    const res = await t.app.inject({ method: 'GET', url: itemsUrl, headers: bob });
    expect(res.statusCode).toBe(404);
    expect(problemDetailsSchema.parse(res.json()).code).toBe('collection_not_found');
  });
});
