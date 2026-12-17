import {
  collectionSchema,
  commentPageSchema,
  commentSchema,
  itemSchema,
  likeCountSchema,
  likeStatusSchema,
  myRatingsSchema,
  ratingSummarySchema,
} from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

describe('Comentarios y me gusta (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;
  let moderator: Auth;
  let collectionId: string;
  let itemId: string;

  const ids = {
    ada: '00000000-0000-7000-8000-000000000001',
    bob: '00000000-0000-7000-8000-000000000002',
    mod: '00000000-0000-7000-8000-000000000003',
  };

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ids.ada, email: 'ada@example.com' });
    bob = await signInAs(t, { id: ids.bob, email: 'bob@example.com' });
    moderator = await signInAs(t, { id: ids.mod, email: 'mod@example.com', role: 'moderator' });
    for (const [headers, handle] of [
      [ada, 'ada_retro'],
      [bob, 'bob'],
      [moderator, 'mod'],
    ] as const) {
      await t.app.inject({
        method: 'PUT',
        url: '/api/v1/me/profile',
        headers,
        payload: { handle, displayName: null, bio: null, country: null },
      });
    }
    // Los perfiles de las pruebas son recientes: se envejece el de Ada para su límite.
    t.clock.advance(8 * 24 * 3600 * 1000);

    const created = await t.app.inject({
      method: 'POST',
      url: '/api/v1/collections',
      headers: ada,
      payload: { typeId: 'videogames', name: 'Retro PAL' },
    });
    collectionId = collectionSchema.parse(created.json()).id;
    const item = await t.app.inject({
      method: 'POST',
      url: `/api/v1/collections/${collectionId}/items`,
      headers: ada,
      payload: { kind: 'game', title: 'Ico', attributes: { platform: PS2.id, format: 'physical' } },
    });
    itemId = itemSchema.parse(item.json()).id;
  });

  afterEach(async () => {
    await t.close();
  });

  const publish = (visibility: string) =>
    t.app.inject({
      method: 'PATCH',
      url: `/api/v1/collections/${collectionId}`,
      headers: ada,
      payload: { visibility },
    });
  const comments = (kind = 'collections', id = collectionId) =>
    `/api/v1/social/${kind}/${id}/comments`;
  const like = (kind = 'collections', id = collectionId) => `/api/v1/social/${kind}/${id}/like`;

  it('solo se comenta lo público: una colección privada responde 404 a todo', async () => {
    const post = await t.app.inject({
      method: 'POST',
      url: comments(),
      headers: bob,
      payload: { body: 'hola' },
    });
    expect(post.statusCode).toBe(404);
    expect((await t.app.inject({ method: 'GET', url: comments() })).statusCode).toBe(404);
    expect(
      (await t.app.inject({ method: 'GET', url: like().replace('/like', '/likes') })).statusCode,
    ).toBe(404);
    expect((await t.app.inject({ method: 'PUT', url: like(), headers: bob })).statusCode).toBe(404);
    expect((await t.app.inject({ method: 'GET', url: comments('items', itemId) })).statusCode).toBe(
      404,
    );
  });

  it('comenta, lista sin cuenta, sanea y muestra solo el alias', async () => {
    await publish('public');
    const post = await t.app.inject({
      method: 'POST',
      url: comments(),
      headers: bob,
      payload: { body: 'Qué **joya** <script>alert(1)</script> [web](javascript:alert(1))' },
    });
    expect(post.statusCode).toBe(201);
    const created = commentSchema.parse(post.json());
    expect(created.body).toBe('Qué **joya** alert(1) web');
    expect(created.author).toEqual({ handle: 'bob', displayName: null });

    const list = await t.app.inject({ method: 'GET', url: comments() });
    expect(list.statusCode).toBe(200);
    expect(commentPageSchema.parse(list.json()).items).toHaveLength(1);
    expect(list.body).not.toContain(ids.bob);
    expect(list.body).not.toContain('bob@example.com');

    // También sobre un ítem público.
    const onItem = await t.app.inject({
      method: 'POST',
      url: comments('items', itemId),
      headers: bob,
      payload: { body: 'Ico es genial' },
    });
    expect(onItem.statusCode).toBe(201);
    expect(
      commentPageSchema.parse(
        (await t.app.inject({ method: 'GET', url: comments('items', itemId) })).json(),
      ).items,
    ).toHaveLength(1);
  });

  it('un ítem oculto o de una colección que vuelve a ser privada deja de admitir comentarios', async () => {
    await publish('public');
    await t.app.inject({
      method: 'PATCH',
      url: `/api/v1/collections/${collectionId}/items/${itemId}`,
      headers: ada,
      payload: { hidden: true },
    });
    const hidden = await t.app.inject({
      method: 'POST',
      url: comments('items', itemId),
      headers: bob,
      payload: { body: 'hola' },
    });
    expect(hidden.statusCode).toBe(404);
    await publish('private');
    expect((await t.app.inject({ method: 'GET', url: comments() })).statusCode).toBe(404);
  });

  it('valida el cuerpo, el tipo de destino y los ids', async () => {
    await publish('public');
    const empty = await t.app.inject({
      method: 'POST',
      url: comments(),
      headers: bob,
      payload: { body: '  <b></b> ' },
    });
    expect(empty.statusCode).toBe(400);
    const extra = await t.app.inject({
      method: 'POST',
      url: comments(),
      headers: bob,
      payload: { body: 'x', admin: true },
    });
    expect(extra.statusCode).toBe(400);
    expect((await t.app.inject({ method: 'GET', url: comments('users') })).statusCode).toBe(404);
    expect(
      (await t.app.inject({ method: 'GET', url: comments('collections', 'no-es-un-id') }))
        .statusCode,
    ).toBe(404);
    expect(
      (await t.app.inject({ method: 'GET', url: `${comments()}?cursor=nope` })).statusCode,
    ).toBe(400);
    const anon = await t.app.inject({ method: 'POST', url: comments(), payload: { body: 'hola' } });
    expect(anon.statusCode).toBe(401);
  });

  it('hace falta perfil para comentar', async () => {
    await publish('public');
    const carol = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000004',
      email: 'carol@example.com',
    });
    const res = await t.app.inject({
      method: 'POST',
      url: comments(),
      headers: carol,
      payload: { body: 'hola' },
    });
    expect(res.statusCode).toBe(409);
  });

  it('pagina del más antiguo al más reciente', async () => {
    await publish('public');
    for (const body of ['uno', 'dos', 'tres']) {
      await t.app.inject({ method: 'POST', url: comments(), headers: ada, payload: { body } });
      t.clock.advance(1000);
    }
    const first = commentPageSchema.parse(
      (await t.app.inject({ method: 'GET', url: `${comments()}?limit=2` })).json(),
    );
    expect(first.items.map((c) => c.body)).toEqual(['uno', 'dos']);
    const next = commentPageSchema.parse(
      (
        await t.app.inject({
          method: 'GET',
          url: `${comments()}?limit=2&cursor=${first.nextCursor ?? ''}`,
        })
      ).json(),
    );
    expect(next.items.map((c) => c.body)).toEqual(['tres']);
    expect(next.nextCursor).toBeNull();
  });

  it('las cuentas nuevas tienen un límite más bajo y se responde 429 con Retry-After', async () => {
    await publish('public');
    // Perfil recién creado: Bob es una cuenta nueva.
    const fresh = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000005',
      email: 'dan@example.com',
    });
    await t.app.inject({
      method: 'PUT',
      url: '/api/v1/me/profile',
      headers: fresh,
      payload: { handle: 'dan', displayName: null, bio: null, country: null },
    });
    const send = () =>
      t.app.inject({ method: 'POST', url: comments(), headers: fresh, payload: { body: 'hola' } });
    for (let i = 0; i < 3; i++) expect((await send()).statusCode).toBe(201);
    const blocked = await send();
    expect(blocked.statusCode).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('retira un comentario su autora o quien modera, y nadie más', async () => {
    await publish('public');
    const post = async (headers: Auth) =>
      commentSchema.parse(
        (
          await t.app.inject({
            method: 'POST',
            url: comments(),
            headers,
            payload: { body: 'hola' },
          })
        ).json(),
      ).id;
    const mine = await post(bob);
    const forbidden = await t.app.inject({
      method: 'DELETE',
      url: `/api/v1/social/comments/${mine}`,
      headers: ada,
    });
    expect(forbidden.statusCode).toBe(403);
    expect(
      (
        await t.app.inject({
          method: 'DELETE',
          url: `/api/v1/social/comments/${mine}`,
          headers: bob,
        })
      ).statusCode,
    ).toBe(204);
    expect(
      (
        await t.app.inject({
          method: 'DELETE',
          url: `/api/v1/social/comments/${mine}`,
          headers: bob,
        })
      ).statusCode,
    ).toBe(404);

    const other = await post(bob);
    expect(
      (
        await t.app.inject({
          method: 'DELETE',
          url: `/api/v1/social/comments/${other}`,
          headers: moderator,
        })
      ).statusCode,
    ).toBe(204);
    expect(
      commentPageSchema.parse((await t.app.inject({ method: 'GET', url: comments() })).json())
        .items,
    ).toEqual([]);
    expect(
      (await t.app.inject({ method: 'DELETE', url: '/api/v1/social/comments/nada', headers: bob }))
        .statusCode,
    ).toBe(404);
    expect(
      (await t.app.inject({ method: 'DELETE', url: `/api/v1/social/comments/${other}` }))
        .statusCode,
    ).toBe(401);
  });

  it('quien deja de moderar no puede retirar comentarios ajenos aunque su token lo diga', async () => {
    await publish('public');
    const other = commentSchema.parse(
      (
        await t.app.inject({
          method: 'POST',
          url: comments(),
          headers: bob,
          payload: { body: 'hola' },
        })
      ).json(),
    ).id;
    const demoted = await t.users.findById(ids.mod);
    if (!demoted) throw new Error('debería existir');
    demoted.changeRole('user', new Date());
    await t.users.save(demoted);

    expect(
      (
        await t.app.inject({
          method: 'DELETE',
          url: `/api/v1/social/comments/${other}`,
          headers: moderator,
        })
      ).statusCode,
    ).toBe(403);
  });

  it('da y quita me gusta, con contador público y estado propio', async () => {
    await publish('public');
    const count = async () =>
      likeCountSchema.parse(
        (await t.app.inject({ method: 'GET', url: like().replace('/like', '/likes') })).json(),
      ).count;
    const liked = async (headers: Auth) =>
      likeStatusSchema.parse((await t.app.inject({ method: 'GET', url: like(), headers })).json())
        .liked;

    expect((await t.app.inject({ method: 'PUT', url: like(), headers: bob })).statusCode).toBe(204);
    expect((await t.app.inject({ method: 'PUT', url: like(), headers: bob })).statusCode).toBe(204);
    expect(
      (await t.app.inject({ method: 'PUT', url: like('items', itemId), headers: bob })).statusCode,
    ).toBe(204);
    expect(await count()).toBe(1);
    expect(await liked(bob)).toBe(true);
    expect(await liked(ada)).toBe(false);

    expect((await t.app.inject({ method: 'DELETE', url: like(), headers: bob })).statusCode).toBe(
      204,
    );
    expect(await count()).toBe(0);
    expect((await t.app.inject({ method: 'PUT', url: like() })).statusCode).toBe(401);
  });

  describe('valoraciones', () => {
    const rating = (kind = 'collections', id = collectionId) =>
      `/api/v1/social/${kind}/${id}/rating`;
    const summary = async (kind = 'collections', id = collectionId) =>
      ratingSummarySchema.parse(
        (await t.app.inject({ method: 'GET', url: `${rating(kind, id)}s` })).json(),
      ).dimensions;
    const vote = (
      headers: Auth,
      dimension: string,
      value: number,
      kind = 'collections',
      id = collectionId,
    ) =>
      t.app.inject({
        method: 'PUT',
        url: rating(kind, id),
        headers,
        payload: { dimension, value },
      });

    it('la mediana no sale hasta tener 3 votos y nadie valora lo propio', async () => {
      await publish('public');
      expect((await vote(ada, 'curation', 5)).statusCode).toBe(403);

      await vote(bob, 'curation', 5);
      await vote(moderator, 'curation', 1);
      let curation = (await summary()).find((d) => d.dimension === 'curation');
      expect(curation).toEqual({ dimension: 'curation', votes: 2, median: null });

      const carol = await signInAs(t, {
        id: '00000000-0000-7000-8000-000000000004',
        email: 'carol@example.com',
      });
      await vote(carol, 'curation', 4);
      curation = (await summary()).find((d) => d.dimension === 'curation');
      expect(curation).toEqual({ dimension: 'curation', votes: 3, median: 4 });
      expect((await summary()).map((d) => d.dimension)).toEqual([
        'curation',
        'presentation',
        'variety',
      ]);
    });

    it('un voto por persona: cambiarlo y quitarlo, con lo propio visible solo para uno mismo', async () => {
      await publish('public');
      await vote(bob, 'curation', 1);
      await vote(bob, 'curation', 5);
      const mine = await t.app.inject({ method: 'GET', url: rating(), headers: bob });
      expect(myRatingsSchema.parse(mine.json()).ratings).toEqual([
        { dimension: 'curation', value: 5 },
      ]);
      expect(
        myRatingsSchema.parse(
          (await t.app.inject({ method: 'GET', url: rating(), headers: moderator })).json(),
        ).ratings,
      ).toEqual([]);

      const removed = await t.app.inject({
        method: 'DELETE',
        url: `${rating()}?dimension=curation`,
        headers: bob,
      });
      expect(removed.statusCode).toBe(204);
      expect(
        myRatingsSchema.parse(
          (await t.app.inject({ method: 'GET', url: rating(), headers: bob })).json(),
        ).ratings,
      ).toEqual([]);
    });

    it('valora ítems con sus propias dimensiones y valida la petición', async () => {
      await publish('public');
      expect((await vote(bob, 'rarity', 4, 'items', itemId)).statusCode).toBe(204);
      expect((await summary('items', itemId)).map((d) => d.dimension)).toEqual([
        'appeal',
        'rarity',
        'condition',
      ]);
      expect((await vote(bob, 'appeal', 4)).statusCode).toBe(400);
      expect((await vote(bob, 'curation', 6)).statusCode).toBe(400);
      expect((await vote(bob, 'curation', 2.5)).statusCode).toBe(400);
      expect(
        (
          await t.app.inject({
            method: 'PUT',
            url: rating(),
            headers: bob,
            payload: { dimension: 'curation', value: 3, extra: 1 },
          })
        ).statusCode,
      ).toBe(400);
      expect(
        (await t.app.inject({ method: 'DELETE', url: `${rating()}?dimension=nada`, headers: bob }))
          .statusCode,
      ).toBe(400);
      expect(
        (
          await t.app.inject({
            method: 'PUT',
            url: rating(),
            payload: { dimension: 'curation', value: 3 },
          })
        ).statusCode,
      ).toBe(401);
    });

    it('lo privado responde 404', async () => {
      expect((await vote(bob, 'curation', 3)).statusCode).toBe(404);
      expect((await t.app.inject({ method: 'GET', url: `${rating()}s` })).statusCode).toBe(404);
    });
  });
});
