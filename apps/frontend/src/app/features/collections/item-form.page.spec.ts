import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { render, screen, waitFor, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { AgentDrafts } from '../../core/agent/agent-drafts';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { stubMicrophone } from '../../shared/testing/media-recorder.testing';
import {
  aCollection,
  anItem,
  API,
  backend,
  COLLECTION_ID,
  collectionsTestingProviders,
  CUSTOM_FIELDS,
  flushCollectionContext,
  ITEM_ID,
  problem,
  PS2,
} from './collections.testing';
import { ItemFormPage } from './item-form.page';

const ITEM_URL = `${API}/collections/${COLLECTION_ID}/items/${ITEM_ID}`;
const SEARCH_URL = `${API}/metadata/search`;
const DETAILS_URL = `${API}/metadata/games/igdb/1001`;

const SHADOW = {
  provider: 'igdb',
  externalId: '1001',
  title: 'Shadow of the Colossus',
  releaseYear: 2005,
  platformIds: [PS2],
  coverUrl: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co1.jpg',
  sourceUrl: 'https://www.igdb.com/games/shadow-of-the-colossus',
  tags: ['Adventure', 'Fantasy', 'Single player'],
};
const SHADOW_DETAILS = {
  ...SHADOW,
  summary: null,
  releaseDate: '2005-10-18',
  genres: [],
  developers: ['Team Ico'],
  publishers: [],
};

async function setup(itemId?: string, collection = aCollection()) {
  await render(ItemFormPage, {
    imports: [provideTestingI18n()],
    providers: collectionsTestingProviders(),
    inputs: { collectionId: COLLECTION_ID, ...(itemId ? { itemId } : {}) },
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const http = backend();
  if (itemId) http.expectOne(ITEM_URL).flush(anItem({ version: 4, tags: ['favorito'] }));
  await flushCollectionContext(http, collection);
  return { http, navigate };
}

type Http = Awaited<ReturnType<typeof setup>>['http'];

async function choose(label: RegExp | string, option: string): Promise<void> {
  await userEvent.click(await screen.findByRole('combobox', { name: label }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

describe('ItemFormPage', () => {
  it('rellena lo que propone un agente, lo avisa y no guarda', async () => {
    const { http } = await setup();

    const result = await TestBed.inject(AgentDrafts).offer({
      form: 'item',
      collectionId: COLLECTION_ID,
      title: 'Ico',
      kind: 'game',
      platformId: PS2,
    });

    expect(result).toEqual({ filled: ['title', 'kind', 'platformId'], rejected: [] });
    const title = await screen.findByRole<HTMLInputElement>('textbox', { name: /Título/ });
    expect(title.value).toBe('Ico');
    expect(screen.getByRole('combobox', { name: /Plataforma/ }).textContent).toContain(
      'PlayStation 2',
    );
    expect(screen.getByText(/Un agente ha rellenado el formulario/)).toBeTruthy();
    http.verify();
  });

  it('otro título del agente suelta la ficha del catálogo que estaba enlazada', async () => {
    await setup();
    const drafts = TestBed.inject(AgentDrafts);
    const draft = { form: 'item', collectionId: COLLECTION_ID } as const;
    await drafts.offer({ ...draft, work: SHADOW_DETAILS });
    expect(await screen.findByRole('link', { name: /IGDB/ })).toBeTruthy();

    await drafts.offer({ ...draft, title: 'Ico' });

    await vi.waitFor(() => {
      expect(screen.queryByRole('link', { name: /IGDB/ })).toBeNull();
    });
  });

  it('alta manual: elegir la clase muestra sus campos y se envía el ítem completo', async () => {
    const user = userEvent.setup();
    const { http, navigate } = await setup();

    expect(screen.queryByRole('combobox', { name: /Formato/ })).toBeNull();
    await choose(/Clase/, 'Juego');
    await user.type(await screen.findByRole('textbox', { name: /Título/ }), 'Ico');
    await choose(/Plataforma/, 'PlayStation 2');
    await choose(/Formato/, 'Físico');
    await choose(/Estado general/, 'Muy bueno');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    const request = http.expectOne(`${API}/collections/${COLLECTION_ID}/items`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({
      kind: 'game',
      title: 'Ico',
      status: 'owned',
      quantity: 1,
      attributes: { platform: PS2, format: 'physical' },
      condition: { grade: 'very_good' },
    });
    request.flush(anItem({ title: 'Ico' }));

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(['/collections', COLLECTION_ID, 'items', ITEM_ID]);
    });
  });

  it('no envía el alta si faltan campos obligatorios de la clase', async () => {
    const user = userEvent.setup();
    const { http } = await setup();
    await choose(/Clase/, 'Juego');
    await user.type(await screen.findByRole('textbox', { name: /Título/ }), 'Ico');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    expect((await screen.findAllByText('Este campo es obligatorio.')).length).toBe(2);
    http.expectNone(`${API}/collections/${COLLECTION_ID}/items`);
  });

  it('al guardar con errores lleva al primero y los nombra junto al botón', async () => {
    const user = userEvent.setup();
    await setup();
    await choose(/Clase/, 'Juego');
    await screen.findByRole('textbox', { name: /Título/ });
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    const title = screen.getByRole('textbox', { name: /Título/ });
    await waitFor(() => {
      expect(document.activeElement).toBe(title);
    });
    expect(screen.getByText('Revisa estos campos: Título, Plataforma, Formato.')).toBeTruthy();

    // El resumen se acorta según se corrigen.
    await user.type(title, 'Ico');
    expect(await screen.findByText('Revisa estos campos: Plataforma, Formato.')).toBeTruthy();
  });

  it('edición: parte de los valores guardados y envía un parche con la versión', async () => {
    const user = userEvent.setup();
    const { http } = await setup(ITEM_ID);

    const title = await screen.findByRole('textbox', { name: /Título/ });
    expect((title as HTMLInputElement).value).toBe('Shadow of the Colossus');
    expect(screen.queryByRole('combobox', { name: /Clase/ })).toBeNull();
    await user.clear(screen.getByRole('textbox', { name: /Etiquetas/ }));
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    const request = http.expectOne(ITEM_URL);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.headers.get('If-Match')).toBe('W/"4"');
    expect(request.request.body).toMatchObject({
      title: 'Shadow of the Colossus',
      tags: [],
      purchasePrice: null,
      condition: null,
      attributes: { platform: PS2, format: 'physical', region: 'pal', edition: null },
    });
    request.flush(problem(409, 'item_version_conflict'), { status: 409, statusText: 'Conflict' });

    expect(
      await screen.findByText(
        'El ítem ha cambiado desde que lo abriste. Recarga e inténtalo de nuevo.',
      ),
    ).toBeTruthy();
  });

  it('muestra bajo el campo el error que el servidor da para un atributo', async () => {
    const user = userEvent.setup();
    const { http } = await setup(ITEM_ID);
    await user.click(await screen.findByRole('button', { name: 'Guardar' }));
    http
      .expectOne(ITEM_URL)
      .flush(
        problem(422, 'validation_failed', [
          { path: 'attributes.platform', code: 'unknown_platform' },
        ]),
        { status: 422, statusText: 'Unprocessable' },
      );

    expect(await screen.findByText('Esa plataforma no está en el catálogo.')).toBeTruthy();
  });

  describe('alta asistida', () => {
    async function searchFor(text: string, http: ReturnType<typeof backend>) {
      await userEvent.type(
        await screen.findByRole('searchbox', { name: 'Título del juego' }),
        text,
      );
      await vi.waitFor(() => {
        expect(http.match((req) => req.url === SEARCH_URL)).toHaveLength(0);
      });
    }

    it('elige un juego del buscador, precarga el formulario y lo enlaza al guardar', async () => {
      const user = userEvent.setup();
      const { http, navigate } = await setup();

      await user.type(await screen.findByRole('searchbox', { name: 'Título del juego' }), 'shadow');
      const search = await vi.waitFor(() => http.expectOne((req) => req.url === SEARCH_URL));
      expect(search.request.params.get('text')).toBe('shadow');
      search.flush({ provider: 'igdb', items: [SHADOW] });

      expect(await screen.findByText('Datos de IGDB')).toBeTruthy();
      const source = screen.getByRole('link', { name: 'Ver en IGDB' });
      expect(source.getAttribute('href')).toBe(SHADOW.sourceUrl);

      await user.click(
        screen.getByRole('button', { name: 'Usar este juego: Shadow of the Colossus' }),
      );
      http.expectOne(DETAILS_URL).flush(SHADOW_DETAILS);

      expect(await screen.findByText(/Juego elegido: Shadow of the Colossus/)).toBeTruthy();
      expect(screen.queryByRole('searchbox', { name: 'Título del juego' })).toBeNull();
      const title = await screen.findByRole('textbox', { name: /Título/ });
      expect((title as HTMLInputElement).value).toBe('Shadow of the Colossus');

      await choose(/Formato/, 'Físico');
      await choose(/Estado general/, 'Muy bueno');
      await user.click(screen.getByRole('button', { name: 'Guardar' }));

      const request = http.expectOne(`${API}/collections/${COLLECTION_ID}/items`);
      expect(request.request.body).toMatchObject({
        kind: 'game',
        title: 'Shadow of the Colossus',
        attributes: { platform: PS2, format: 'physical' },
        metadata: { provider: 'igdb', externalId: '1001' },
      });
      request.flush(anItem());
      await vi.waitFor(() => {
        expect(navigate).toHaveBeenCalled();
      });
    });

    describe('escáner de códigos', () => {
      const BARCODE = '4006381333931';
      const CODE_URL = `${API}/barcodes/${BARCODE}`;

      async function scan(code: string) {
        const user = userEvent.setup();
        const ctx = await setup();
        await user.click(await screen.findByRole('button', { name: 'Escanear código de barras' }));
        await user.type(await screen.findByRole('textbox', { name: /escribe el número/ }), code);
        await user.click(screen.getByRole('button', { name: 'Usar código' }));
        return { user, ...ctx };
      }

      it('un código conocido precarga la ficha sin buscar por título', async () => {
        const { http } = await scan(BARCODE);
        (await vi.waitFor(() => http.expectOne(CODE_URL))).flush({
          barcode: BARCODE,
          provider: 'igdb',
          externalId: '1001',
          title: 'Shadow of the Colossus',
          platformId: PS2,
        });
        (await vi.waitFor(() => http.expectOne(DETAILS_URL))).flush(SHADOW_DETAILS);

        expect(await screen.findByText(/Juego elegido: Shadow of the Colossus/)).toBeTruthy();
      });

      it('un código desconocido se recuerda al elegir el juego por título', async () => {
        const { user, http } = await scan(BARCODE);
        (await vi.waitFor(() => http.expectOne(CODE_URL))).flush(
          problem(404, 'barcode_not_found'),
          { status: 404, statusText: 'Not Found' },
        );
        expect(await screen.findByText(/Todavía no conocemos ese código/)).toBeTruthy();

        await user.type(
          await screen.findByRole('searchbox', { name: 'Título del juego' }),
          'shadow',
        );
        const search = await vi.waitFor(() => http.expectOne((req) => req.url === SEARCH_URL));
        search.flush({ provider: 'igdb', items: [SHADOW] });
        await user.click(
          await screen.findByRole('button', { name: 'Usar este juego: Shadow of the Colossus' }),
        );
        http.expectOne(DETAILS_URL).flush(SHADOW_DETAILS);

        const confirm = await vi.waitFor(() =>
          http.expectOne((req) => req.method === 'PUT' && req.url === CODE_URL),
        );
        expect(confirm.request.body).toMatchObject({
          provider: 'igdb',
          externalId: '1001',
          title: 'Shadow of the Colossus',
        });
        confirm.flush({});
      });

      it('un código inválido avisa y no busca nada más', async () => {
        const { http } = await scan('123');
        (await vi.waitFor(() => http.expectOne(`${API}/barcodes/123`))).flush(
          problem(400, 'invalid_barcode'),
          { status: 400, statusText: 'Bad Request' },
        );
        expect(await screen.findByText(/Ese código no es válido/)).toBeTruthy();
      });
    });

    describe('foto de la portada', () => {
      const COVER_URL = `${API}/metadata/cover-identifications`;
      const PHOTOS_URL = `${API}/collections/${COLLECTION_ID}/items/${ITEM_ID}/photos`;
      const photo = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'portada.jpg', {
        type: 'image/jpeg',
      });

      /** Hace la «foto» con la cámara y responde la identificación del servidor. */
      async function identify(response: object, init?: { status: number; statusText: string }) {
        const user = userEvent.setup();
        const ctx = await setup();
        await screen.findByRole('button', { name: 'Hacer foto' });
        const camera = document.querySelector<HTMLInputElement>('input[capture]');
        if (!camera) throw new Error('falta el selector de la cámara');
        await user.upload(camera, photo);
        const request = await vi.waitFor(() => ctx.http.expectOne(COVER_URL));
        expect(request.request.method).toBe('POST');
        expect(request.request.body).toBe(photo);
        request.flush(response, init);
        return { user, ...ctx };
      }

      async function pickAndSave(user: ReturnType<typeof userEvent.setup>, http: Http) {
        await user.click(
          await screen.findByRole('button', { name: 'Usar este juego: Shadow of the Colossus' }),
        );
        http.expectOne(DETAILS_URL).flush(SHADOW_DETAILS);
        await screen.findByText(/Juego elegido: Shadow of the Colossus/);
      }

      async function save(user: ReturnType<typeof userEvent.setup>, http: Http) {
        await choose(/Formato/, 'Físico');
        await choose(/Estado general/, 'Muy bueno');
        await user.click(screen.getByRole('button', { name: 'Guardar' }));
        const request = http.expectOne(`${API}/collections/${COLLECTION_ID}/items`);
        request.flush(anItem());
        return request;
      }

      const IDENTIFIED = {
        titles: ['SHADOW OF THE COLOSSUS', 'COLOSSUS'],
        query: 'SHADOW OF THE COLOSSUS',
        platformId: PS2,
        provider: 'igdb',
        items: [SHADOW],
      };

      it('lee la portada, propone los juegos y guarda la foto en el ítem si se pide', async () => {
        const { user, http, navigate } = await identify(IDENTIFIED);

        expect(
          await screen.findByText('Hemos leído «SHADOW OF THE COLOSSUS» en la portada.'),
        ).toBeTruthy();
        expect(screen.getByRole('button', { name: 'COLOSSUS' })).toBeTruthy();
        await pickAndSave(user, http);
        await user.click(
          screen.getByRole('checkbox', { name: 'Guardar la foto de la portada en el ítem' }),
        );
        const created = await save(user, http);

        expect(created.request.body).toMatchObject({
          title: 'Shadow of the Colossus',
          attributes: { platform: PS2 },
          metadata: { provider: 'igdb', externalId: '1001' },
        });
        const upload = await vi.waitFor(() => http.expectOne(PHOTOS_URL));
        expect(upload.request.body).toBe(photo);
        upload.flush({});
        await vi.waitFor(() => {
          expect(navigate).toHaveBeenCalled();
        });
      });

      it('sin marcarlo, la foto no se guarda', async () => {
        const { user, http, navigate } = await identify(IDENTIFIED);
        await pickAndSave(user, http);
        await save(user, http);

        await vi.waitFor(() => {
          expect(navigate).toHaveBeenCalled();
        });
        http.expectNone(PHOTOS_URL);
      });

      it('prueba otro de los textos leídos si el primero no era el título', async () => {
        const { user, http } = await identify(IDENTIFIED);

        await user.click(await screen.findByRole('button', { name: 'COLOSSUS' }));

        const search = await vi.waitFor(() => http.expectOne((req) => req.url === SEARCH_URL));
        expect(search.request.params.get('text')).toBe('COLOSSUS');
        expect(search.request.params.get('platform')).toBe(PS2);
      });

      it('si no lee texto lo dice y deja buscar por título', async () => {
        await identify({ titles: [], query: null, platformId: null, provider: null, items: [] });

        expect(await screen.findByText(/No hemos podido leer el título en la foto/)).toBeTruthy();
        expect(screen.getByRole('searchbox', { name: 'Título del juego' })).toBeTruthy();
      });

      it('avisa cuando se acaba el cupo diario de fotos', async () => {
        await identify(problem(429, 'cover.daily_limit'), {
          status: 429,
          statusText: 'Too Many Requests',
        });

        expect(
          await screen.findByText(/Has llegado al máximo de fotos de portada por hoy/),
        ).toBeTruthy();
      });
    });

    describe('por voz', () => {
      const VOICE_URL = `${API}/metadata/voice-identifications`;

      afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
      });

      /** Dicta el juego con el micrófono simulado y responde lo que entendió el servidor. */
      async function dictate(response: object, init?: { status: number; statusText: string }) {
        const { recording } = stubMicrophone();
        const ctx = await setup();
        const user = userEvent.setup();
        // Dos segundos de grabación, sin esperar de verdad.
        const now = vi.spyOn(Date, 'now').mockReturnValue(10_000);
        await user.click(await screen.findByRole('button', { name: 'Dictar el juego' }));
        now.mockReturnValue(12_000);
        await user.click(await screen.findByRole('button', { name: 'Terminar' }));
        now.mockRestore();
        const request = await vi.waitFor(() => ctx.http.expectOne(VOICE_URL));
        expect(request.request.method).toBe('POST');
        // La grabación que se envía es la que salió del micrófono.
        expect(request.request.body).toBeInstanceOf(Blob);
        expect((request.request.body as Blob).size).toBe(recording.size);
        request.flush(response, init);
        return { user, ...ctx };
      }

      const HEARD = {
        transcript: 'Tengo el Shadow of the Colossus de la Play 2 precintado, edición limitada',
        query: 'Shadow of the Colossus',
        platformId: PS2,
        releaseYear: 2005,
        copy: { format: 'physical', completeness: 'sealed', edition: 'Limitada' },
        provider: 'igdb',
        source: 'provider',
        items: [SHADOW],
      };

      it('entiende el juego, enseña lo entendido y precarga los datos de la copia', async () => {
        const { user, http } = await dictate(HEARD);

        expect(await screen.findByText(`Hemos entendido: «${HEARD.transcript}».`)).toBeTruthy();
        expect(
          screen.getByText(
            'Lo que has dicho de tu copia: PlayStation 2 · de 2005 · edición Limitada · Precintado · Físico. Lo rellenaremos al elegir el juego.',
          ),
        ).toBeTruthy();
        await user.click(
          await screen.findByRole('button', { name: 'Usar este juego: Shadow of the Colossus' }),
        );
        http.expectOne(DETAILS_URL).flush(SHADOW_DETAILS);
        await screen.findByText(/Juego elegido: Shadow of the Colossus/);
        await choose(/Estado general/, 'Muy bueno');
        await user.click(screen.getByRole('button', { name: 'Guardar' }));

        const created = http.expectOne(`${API}/collections/${COLLECTION_ID}/items`);
        expect(created.request.body).toMatchObject({
          title: 'Shadow of the Colossus',
          attributes: {
            platform: PS2,
            format: 'physical',
            completeness: 'sealed',
            edition: 'Limitada',
          },
          metadata: { provider: 'igdb', externalId: '1001' },
        });
      });

      it('si no entiende el título lo dice y deja buscar a mano', async () => {
        await dictate({ ...HEARD, query: null, items: [], provider: null, source: null });

        expect(await screen.findByText(/No hemos entendido el título/)).toBeTruthy();
        expect(screen.getByRole('searchbox', { name: 'Título del juego' })).toBeTruthy();
      });

      it('avisa si la búsqueda por voz no está disponible', async () => {
        await dictate(problem(503, 'voice.not_configured'), {
          status: 503,
          statusText: 'Service Unavailable',
        });

        expect(await screen.findByText(/Ahora mismo no podemos usar la voz/)).toBeTruthy();
      });
    });

    it('al quitar el juego elegido el alta vuelve a ser manual', async () => {
      const user = userEvent.setup();
      const { http } = await setup();
      await user.type(await screen.findByRole('searchbox', { name: 'Título del juego' }), 'shadow');
      const search = await vi.waitFor(() => http.expectOne((req) => req.url === SEARCH_URL));
      search.flush({ provider: 'igdb', items: [SHADOW] });
      await user.click(
        await screen.findByRole('button', { name: 'Usar este juego: Shadow of the Colossus' }),
      );
      http.expectOne(DETAILS_URL).flush(SHADOW_DETAILS);

      await user.click(await screen.findByRole('button', { name: 'Quitar' }));
      expect(await screen.findByRole('searchbox', { name: 'Título del juego' })).toBeTruthy();

      await choose(/Formato/, 'Físico');
      await choose(/Estado general/, 'Muy bueno');
      await user.click(screen.getByRole('button', { name: 'Guardar' }));
      const request = http.expectOne(`${API}/collections/${COLLECTION_ID}/items`);
      expect(request.request.body).not.toHaveProperty('metadata');
    });

    it('avisa de que los juegos salen de nuestro catálogo y deja buscar fuera', async () => {
      const user = userEvent.setup();
      const { http } = await setup();
      await user.type(await screen.findByRole('searchbox', { name: 'Título del juego' }), 'shadow');
      const local = await vi.waitFor(() => http.expectOne((req) => req.url === SEARCH_URL));
      local.flush({ provider: 'igdb', source: 'catalog', items: [SHADOW] });

      expect(await screen.findByText(/Resultados de nuestro catálogo/)).toBeTruthy();
      await user.click(
        screen.getByRole('button', {
          name: '¿No es ninguno de estos? Buscar fuera de nuestro catálogo',
        }),
      );

      const outside = http.expectOne((req) => req.url === SEARCH_URL);
      expect(outside.request.params.get('text')).toBe('shadow');
      expect(outside.request.params.get('skipCatalog')).toBe('true');
      outside.flush({ provider: 'igdb', source: 'provider', items: [SHADOW] });
      await vi.waitFor(() => {
        expect(screen.queryByText(/Resultados de nuestro catálogo/)).toBeNull();
      });
    });

    it('afina la búsqueda con las etiquetas de los resultados', async () => {
      const user = userEvent.setup();
      const { http } = await setup();
      await user.type(await screen.findByRole('searchbox', { name: 'Título del juego' }), 'shadow');
      const first = await vi.waitFor(() => http.expectOne((req) => req.url === SEARCH_URL));
      first.flush({ provider: 'igdb', source: 'provider', items: [SHADOW] });

      const tags = await screen.findByRole('group', { name: 'Afinar por etiquetas' });
      expect(screen.getByText(/Adventure · Fantasy · Single player/)).toBeTruthy();
      await user.click(within(tags).getByRole('button', { name: 'Fantasy' }));

      const filtered = http.expectOne((req) => req.url === SEARCH_URL);
      expect(filtered.request.params.get('tags')).toBe('Fantasy');
      filtered.flush({ provider: 'igdb', source: 'provider', items: [] });
      expect(
        await screen.findByText(
          'Ningún juego tiene todas esas etiquetas. Quita alguna para ver más.',
        ),
      ).toBeTruthy();

      await user.click(screen.getByRole('button', { name: 'Quitar etiquetas' }));
      const cleared = http.expectOne((req) => req.url === SEARCH_URL);
      expect(cleared.request.params.has('tags')).toBe(false);
      cleared.flush({ provider: 'igdb', source: 'provider', items: [SHADOW] });
    });

    it('si el buscador no está configurado lo avisa y deja el alta manual', async () => {
      const user = userEvent.setup();
      const { http } = await setup();
      await user.type(await screen.findByRole('searchbox', { name: 'Título del juego' }), 'shadow');
      const search = await vi.waitFor(() => http.expectOne((req) => req.url === SEARCH_URL));
      search.flush(problem(503, 'metadata.not_configured'), {
        status: 503,
        statusText: 'Service Unavailable',
      });

      expect(
        await screen.findByText(
          'Ahora mismo no podemos buscar juegos. Puedes rellenar el formulario a mano.',
        ),
      ).toBeTruthy();
      expect(screen.getByRole('combobox', { name: /Clase/ })).toBeTruthy();
    });

    it('no busca con menos de dos letras', async () => {
      const { http } = await setup();
      await searchFor('s', http);
      await new Promise((resolve) => setTimeout(resolve, 400));
      http.expectNone((req) => req.url === SEARCH_URL);
    });

    it('en la edición no ofrece el buscador', async () => {
      await setup(ITEM_ID);
      await screen.findByRole('textbox', { name: /Título/ });
      expect(screen.queryByRole('searchbox', { name: 'Título del juego' })).toBeNull();
    });
  });

  describe('campos propios de la colección', () => {
    async function setupCustom(itemId?: string) {
      await render(ItemFormPage, {
        imports: [provideTestingI18n()],
        providers: collectionsTestingProviders(),
        inputs: { collectionId: COLLECTION_ID, ...(itemId ? { itemId } : {}) },
      });
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const http = backend();
      if (itemId) {
        http.expectOne(ITEM_URL).flush(
          anItem({
            version: 2,
            // `cf_gone0001` es de un campo que ya se borró: no se muestra ni se envía.
            customValues: { cf_hours001: 40, cf_gone0001: 'x' },
          }),
        );
      }
      await flushCollectionContext(http, aCollection({ customFields: CUSTOM_FIELDS }));
      return http;
    }

    it('pinta los campos con sus etiquetas literales y envía customValues en el alta', async () => {
      const user = userEvent.setup();
      const http = await setupCustom();

      expect(await screen.findByRole('group', { name: 'Campos propios' })).toBeTruthy();
      await choose(/Clase/, 'Juego');
      await user.type(await screen.findByRole('textbox', { name: /Título/ }), 'Ico');
      await choose(/Plataforma/, 'PlayStation 2');
      await choose(/Formato/, 'Físico');
      expect(screen.getByRole('spinbutton', { name: 'Horas' })).toBeTruthy();
      await choose('Balda', 'Arriba');
      await user.click(screen.getByRole('button', { name: 'Guardar' }));

      const request = http.expectOne(`${API}/collections/${COLLECTION_ID}/items`);
      expect(request.request.body).toMatchObject({
        customValues: { cf_shelf001: 'o_top00001' },
      });
    });

    it('edición: parte de los valores definidos y vacía con null los que se borran', async () => {
      const user = userEvent.setup();
      const http = await setupCustom(ITEM_ID);

      const hours = await screen.findByRole('spinbutton', { name: 'Horas' });
      expect((hours as HTMLInputElement).value).toBe('40');
      await user.clear(hours);
      await user.click(screen.getByRole('button', { name: 'Guardar' }));

      const request = http.expectOne(ITEM_URL);
      expect(request.request.body.customValues).toEqual({
        cf_hours001: null,
        cf_shelf001: null,
      });
    });

    it('muestra bajo el campo propio el error que da el servidor', async () => {
      const user = userEvent.setup();
      const http = await setupCustom(ITEM_ID);
      await screen.findByRole('spinbutton', { name: 'Horas' });
      await user.click(screen.getByRole('button', { name: 'Guardar' }));

      http
        .expectOne(ITEM_URL)
        .flush(
          problem(400, 'validation_failed', [
            { path: 'customValues.cf_hours001', code: 'too_small' },
          ]),
          { status: 400, statusText: 'Bad Request' },
        );

      expect(await screen.findByText('El valor está fuera del rango permitido.')).toBeTruthy();
    });
  });

  describe('alta asistida de películas', () => {
    const MOVIE_SEARCH_URL = `${API}/metadata/types/movies/search`;
    const BLADE_RUNNER = {
      provider: 'tmdb',
      externalId: '78',
      title: 'Blade Runner',
      subtitle: null,
      releaseYear: 1982,
      coverUrl: null,
      sourceUrl: 'https://www.themoviedb.org/movie/78',
      facts: {},
    };
    const movies = () => setup(undefined, aCollection({ typeId: 'movies', name: 'Videoteca' }));

    it('elige una película, precarga título y clase y la enlaza con TMDB al guardar', async () => {
      const user = userEvent.setup();
      const { http } = await movies();

      expect(screen.queryByRole('textbox', { name: 'Título del juego' })).toBeNull();
      await user.type(
        await screen.findByRole('searchbox', { name: 'Título de la película' }),
        'blade runner',
      );
      const search = await vi.waitFor(() => http.expectOne((req) => req.url === MOVIE_SEARCH_URL));
      search.flush({ provider: 'tmdb', source: 'catalog', items: [BLADE_RUNNER] });
      expect(await screen.findByText('Estas películas ya están en nuestro catálogo.')).toBeTruthy();
      expect(
        screen.getByText(/Este producto usa la API de TMDB, pero TMDB no lo respalda/),
      ).toBeTruthy();

      await user.click(screen.getByRole('button', { name: 'Usar esta película: Blade Runner' }));
      http.expectOne(`${API}/metadata/types/movies/works/tmdb/78`).flush({
        ...BLADE_RUNNER,
        summary: null,
        releaseDate: '1982-06-25',
        facts: { runtimeMinutes: 117, directors: ['Ridley Scott'] },
      });

      expect(await screen.findByText('Película elegida: Blade Runner.')).toBeTruthy();
      const title = screen.getByRole('textbox', { name: /^Título/ });
      expect((title as HTMLInputElement).value).toBe('Blade Runner');
      await choose(/Formato/, 'Blu-ray');
      await choose(/Estado general/, 'Muy bueno');
      await user.click(screen.getByRole('button', { name: 'Guardar' }));

      const request = http.expectOne(`${API}/collections/${COLLECTION_ID}/items`);
      expect(request.request.body).toMatchObject({
        kind: 'movie',
        title: 'Blade Runner',
        attributes: { format: 'bluray' },
        metadata: { provider: 'tmdb', externalId: '78' },
      });
    });

    it('al cambiar el año repite la búsqueda con ese filtro', async () => {
      const user = userEvent.setup();
      const { http } = await movies();

      await user.type(
        await screen.findByRole('searchbox', { name: 'Título de la película' }),
        'dune',
      );
      (await vi.waitFor(() => http.expectOne((req) => req.url === MOVIE_SEARCH_URL))).flush({
        provider: 'tmdb',
        source: 'provider',
        items: [],
      });
      const year = screen.getByRole('spinbutton', { name: 'Año de estreno' });
      await user.click(year);
      await user.paste('1984');
      await user.tab();

      const requests = await vi.waitFor(() => {
        const found = http.match((req) => req.url === MOVIE_SEARCH_URL);
        expect(found.length).toBeGreaterThan(0);
        return found;
      });
      expect(requests.at(-1)?.request.params.getAll('filter')).toEqual(['year:1984']);
      expect((year as HTMLInputElement).value).toBe('1984');
    });

    it('si el catálogo no tiene la suya, busca directamente en TMDB', async () => {
      const user = userEvent.setup();
      const { http } = await movies();

      await user.type(
        await screen.findByRole('searchbox', { name: 'Título de la película' }),
        'dune',
      );
      (await vi.waitFor(() => http.expectOne((req) => req.url === MOVIE_SEARCH_URL))).flush({
        provider: 'tmdb',
        source: 'catalog',
        items: [{ ...BLADE_RUNNER, externalId: '438631', title: 'Dune', releaseYear: 2021 }],
      });
      await user.click(
        await screen.findByRole('button', { name: '¿No está la tuya? Buscar en TMDB' }),
      );

      const direct = http.expectOne((req) => req.url === MOVIE_SEARCH_URL);
      expect(direct.request.params.get('skipCatalog')).toBe('true');
    });
  });

  it('elige una carta por expansión, con la escala y la gradación de las cartas', async () => {
    const user = userEvent.setup();
    const { http } = await setup(
      undefined,
      aCollection({ typeId: 'magic_cards', name: 'Mis cartas' }),
    );
    await user.type(await screen.findByRole('searchbox', { name: 'Nombre de la carta' }), 'rayo');
    await user.type(screen.getByRole('textbox', { name: 'Expansión' }), 'm10');
    const search = await vi.waitFor(() =>
      http.expectOne((req) => req.url === `${API}/metadata/types/magic_cards/search`),
    );
    // Una sola búsqueda con todo lo escrito, no una por letra.
    expect(search.request.params.getAll('filter')).toEqual(['set:m10']);
    const card = {
      provider: 'scryfall',
      externalId: 'm10-146',
      title: 'Relámpago',
      subtitle: 'Magic 2010 · 146',
      releaseYear: 2009,
      coverUrl: null,
      sourceUrl: 'https://scryfall.com/card/m10/146',
      facts: {},
    };
    search.flush({ provider: 'scryfall', source: 'provider', items: [card] });
    expect(await screen.findByText('Magic 2010 · 146')).toBeTruthy();
    expect(screen.getByText(/Contenido de fans no oficial/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Usar esta carta: Relámpago' }));
    http
      .expectOne(`${API}/metadata/types/magic_cards/works/scryfall/m10-146`)
      .flush({ ...card, summary: null, releaseDate: '2009-07-17' });
    await screen.findByText('Carta elegida: Relámpago.');

    await user.type(screen.getByRole('textbox', { name: /Empresa que la ha gradado/ }), 'PSA');
    await user.type(screen.getByRole('textbox', { name: /Nota de la gradación/ }), '9');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Este campo es obligatorio.')).toBeTruthy();

    await choose(/Estado general/, 'Casi perfecta (Near Mint)');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    const request = http.expectOne(`${API}/collections/${COLLECTION_ID}/items`);
    expect(request.request.body).toMatchObject({
      kind: 'card',
      condition: { grade: 'near_mint', professionalGrading: { company: 'PSA', grade: '9' } },
      metadata: { provider: 'scryfall', externalId: 'm10-146' },
    });
  });

  it('un juego de mesa se da de alta a mano, sin buscador', async () => {
    const user = userEvent.setup();
    const { http } = await setup(
      undefined,
      aCollection({ typeId: 'boardgames', name: 'Ludoteca' }),
    );
    await user.type(await screen.findByRole('textbox', { name: /Título/ }), 'Catan');
    expect(screen.queryByRole('searchbox')).toBeNull();
    const numbers: [RegExp, string][] = [
      [/Jugadores \(mínimo\)/, '3'],
      [/Jugadores \(máximo\)/, '4'],
      [/Duración/, '75'],
      [/Edad mínima/, '10'],
    ];
    for (const [name, value] of numbers) {
      await user.click(screen.getByRole('spinbutton', { name }));
      await user.paste(value);
      await user.tab();
    }
    await user.type(screen.getByRole('textbox', { name: /Editorial/ }), 'Devir');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    const request = http.expectOne(`${API}/collections/${COLLECTION_ID}/items`);
    expect(request.request.body).toMatchObject({
      kind: 'boardgame',
      title: 'Catan',
      attributes: {
        minPlayers: 3,
        maxPlayers: 4,
        playingTime: 75,
        minAge: 10,
        publisher: 'Devir',
      },
    });
    expect(request.request.body).not.toHaveProperty('metadata');
  });

  describe('alta asistida de libros', () => {
    const BOOK_SEARCH_URL = `${API}/metadata/types/books/search`;
    const SOMBRA = {
      provider: 'openlibrary',
      externalId: 'OL37070014M',
      title: 'La sombra del viento',
      subtitle: 'Carlos Ruiz Zafón · Booket',
      releaseYear: 2016,
      coverUrl: null,
      sourceUrl: 'https://openlibrary.org/books/OL37070014M',
      facts: { isbn13: '9788408163435' },
    };

    /** Escribe un código en el escáner (sin cámara) y devuelve la búsqueda que lanza. */
    async function scan(code: string) {
      const user = userEvent.setup();
      const { http } = await setup(undefined, aCollection({ typeId: 'books', name: 'Biblioteca' }));
      await user.type(await screen.findByRole('textbox', { name: 'Editorial' }), 'otra');
      await user.type(screen.getByRole('searchbox', { name: 'Título o ISBN' }), 'sombra');
      const typed = await vi.waitFor(() => http.expectOne((req) => req.url === BOOK_SEARCH_URL));
      expect(typed.request.params.getAll('filter')).toEqual(['publisher:otra']);
      typed.flush({ provider: 'openlibrary', source: 'provider', items: [] });
      await user.click(screen.getByRole('button', { name: 'Escanear código de barras' }));
      await user.type(await screen.findByRole('textbox', { name: /código/i }), code);
      await user.click(screen.getByRole('button', { name: 'Usar código' }));
      const search = await vi.waitFor(() => http.expectOne((req) => req.url === BOOK_SEARCH_URL));
      return { http, user, search };
    }

    it('al escanear un ISBN con una sola edición la elige y la enlaza al guardar', async () => {
      const { http, user, search } = await scan('9788408163435');
      expect(search.request.params.get('text')).toBe('9788408163435');
      // Los filtros escritos antes no pueden esconder el libro escaneado.
      expect(search.request.params.getAll('filter')).toBeNull();
      search.flush({ provider: 'openlibrary', source: 'catalog', items: [SOMBRA] });

      const details = await vi.waitFor(() =>
        http.expectOne(`${API}/metadata/types/books/works/openlibrary/OL37070014M`),
      );
      details.flush({ ...SOMBRA, summary: null, releaseDate: null });
      expect(await screen.findByText('Libro elegido: La sombra del viento.')).toBeTruthy();

      await choose(/Formato/, 'Tapa dura');
      await user.click(screen.getByRole('button', { name: 'Guardar' }));
      const request = http.expectOne(`${API}/collections/${COLLECTION_ID}/items`);
      expect(request.request.body).toMatchObject({
        kind: 'book',
        title: 'La sombra del viento',
        attributes: { format: 'hardcover' },
        metadata: { provider: 'openlibrary', externalId: 'OL37070014M' },
      });
    });

    it('si dos ediciones comparten el ISBN, deja elegir', async () => {
      const { http, search } = await scan('9788408043645');
      const other = { ...SOMBRA, externalId: 'OL2M', subtitle: 'Carlos Ruiz Zafón · Planeta' };
      search.flush({ provider: 'openlibrary', source: 'provider', items: [SOMBRA, other] });

      expect(await screen.findByText('Carlos Ruiz Zafón · Planeta')).toBeTruthy();
      expect(
        screen.getAllByRole('button', { name: 'Usar este libro: La sombra del viento' }),
      ).toHaveLength(2);
      http.expectNone((req) => req.url.includes('/works/'));
    });
  });
});
