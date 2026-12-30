import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AgentDrafts } from '../../core/agent/agent-drafts';
import { AgentToolsSettings } from '../../core/agent/agent-tools-settings';
import { MODEL_CONTEXT, type AgentTool } from '../../core/agent/model-context';
import { SessionStore } from '../../core/auth/session.store';
import { aSession } from '../../core/auth/session.testing';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { AgentTools } from './agent-tools';

const API = '/api/v1';
const COLLECTION = '0194a000-0000-7000-8000-000000000001';
const PS2 = '01940000-0000-7000-8000-000000000202';

/** Todo lo que es de la persona y no debe llegar nunca a un agente. */
const PRIVATE = {
  purchasePrice: { amountMinor: 987_654, currency: 'EUR' },
  purchasePlace: 'SECRETO-tienda',
  acquiredAt: '1999-01-31',
  description: 'SECRETO-notas',
  status: 'lent',
  quantity: 7777,
  condition: { grade: 'very_good', notes: 'SECRETO-estado' },
  tags: ['SECRETO-etiqueta'],
  attributes: { serialNumber: 'SECRETO-serie', format: 'SECRETO-formato' },
  customValues: { cf_hours001: 'SECRETO-propio' },
};
const SECRETS = /SECRETO|987654|1999-01-31|7777|very_good|lent/;

const item = (overrides: object = {}) => ({
  id: '0194a000-0000-7000-8000-000000000101',
  collectionId: COLLECTION,
  kind: 'game',
  title: 'Shadow of the Colossus',
  platformId: PS2,
  hidden: false,
  work: {
    releaseYear: 2005,
    subtitle: null,
    coverUrl: 'https://img.example/c.jpg',
    provider: 'igdb',
  },
  ...PRIVATE,
  ...overrides,
});

const platforms = { items: [{ id: PS2, name: 'PlayStation 2', slug: 'ps2' }] };

function setup({ enabled = true } = {}) {
  localStorage.clear();
  const registered: { tool: AgentTool; signal: AbortSignal }[] = [];
  TestBed.configureTestingModule({
    imports: [provideTestingI18n()],
    providers: [
      provideRouter([{ path: '**', children: [] }]),
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      {
        provide: MODEL_CONTEXT,
        useValue: {
          registerTool: (tool: AgentTool, { signal }: { signal: AbortSignal }) =>
            registered.push({ tool, signal }),
        },
      },
    ],
  });
  TestBed.inject(SessionStore).start(aSession());
  const settings = TestBed.inject(AgentToolsSettings);
  if (enabled) settings.setEnabled(true);
  const agentTools = TestBed.inject(AgentTools);
  agentTools.sync();
  const http = TestBed.inject(HttpTestingController);

  const respond = async (path: string, body: object) => {
    const request = await vi.waitFor(() => http.expectOne((r) => r.url === `${API}${path}`));
    request.flush(body);
    return request.request;
  };
  const call = async (name: string, input: Record<string, unknown> = {}) => {
    const found = registered.find((r) => r.tool.name === name);
    if (!found) throw new Error(`sin herramienta ${name}`);
    return found.tool.execute(input);
  };
  return { registered, settings, agentTools, http, respond, call };
}

describe('herramientas para agentes (WebMCP)', () => {
  it('están apagadas por defecto: no se registra ninguna', () => {
    const { registered, settings } = setup({ enabled: false });
    expect(settings.enabled()).toBe(false);
    expect(registered).toHaveLength(0);
  });

  it('ofrecen exactamente estas: ninguna borra, comparte, envía ni guarda', () => {
    const { registered } = setup();
    expect(registered.map((r) => r.tool.name).sort()).toEqual([
      'fill_collection_form',
      'fill_item_form',
      'fill_wishlist_form',
      'get_public_collection',
      'list_collection_types',
      'list_my_collections',
      'open_screen',
      'search_catalog',
      'search_my_items',
    ]);
  });

  it('al apagarlas o cerrar la sesión se retiran y dejan de responder', async () => {
    const { registered, settings, agentTools, call } = setup();
    settings.setEnabled(false);
    agentTools.sync();
    expect(registered.every((r) => r.signal.aborted)).toBe(true);
    expect(JSON.parse(await call('list_my_collections'))).toEqual({ error: 'disabled' });

    settings.setEnabled(true);
    TestBed.inject(SessionStore).clear();
    expect(settings.enabled()).toBe(false);
  });

  it('buscar mis ítems entrega solo datos públicos de la obra, nunca los de mi copia', async () => {
    const { call, respond } = setup();
    const result = call('search_my_items', { collectionId: COLLECTION });
    await respond(`/collections/${COLLECTION}/items`, {
      items: [item(), item({ title: 'SECRETO-oculto', hidden: true })],
      groups: [],
      nextCursor: null,
    });
    await respond('/platforms', platforms);

    const text = await result;
    expect(text).not.toMatch(SECRETS);
    expect(JSON.parse(text)).toEqual({
      items: [
        {
          title: 'Shadow of the Colossus',
          kind: 'game',
          platform: 'PlayStation 2',
          releaseYear: 2005,
          subtitle: null,
        },
      ],
      nextCursor: null,
    });
  });

  it('el cursor de página no lleva dentro el título de un ítem oculto', async () => {
    const { call, respond, http } = setup();
    // El cursor del servidor es el título y el id del último ítem, en base64.
    const cursor = btoa(JSON.stringify(['secreto-oculto', 'id']));
    const first = call('search_my_items', { collectionId: COLLECTION });
    await respond(`/collections/${COLLECTION}/items`, {
      items: [item()],
      groups: [],
      nextCursor: cursor,
    });
    await respond('/platforms', platforms);
    const { nextCursor } = JSON.parse(await first) as { nextCursor: string };
    expect(nextCursor).not.toBe(cursor);

    const second = call('search_my_items', { collectionId: COLLECTION, cursor: nextCursor });
    const request = await respond(`/collections/${COLLECTION}/items`, {
      items: [],
      groups: [],
      nextCursor: null,
    });
    expect(request.params.get('cursor')).toBe(cursor);
    await second;

    expect(JSON.parse(await call('search_my_items', { collectionId: COLLECTION, cursor }))).toEqual(
      { error: 'invalid_input', field: 'cursor' },
    );
    http.verify();
  });

  it('las colecciones, propias o ajenas, tampoco sueltan datos privados', async () => {
    const { call, respond } = setup();
    const mine = call('list_my_collections');
    await respond('/collections', {
      items: [
        {
          id: COLLECTION,
          typeId: 'videogames',
          name: 'Retro',
          description: 'SECRETO-descripcion',
          currency: 'EUR',
          shareId: 'SECRETO-enlace',
          visibility: 'private',
        },
      ],
    });
    expect(JSON.parse(await mine)).toEqual({
      collections: [{ collectionId: COLLECTION, name: 'Retro', typeId: 'videogames' }],
    });

    const shared = call('get_public_collection', { collectionId: COLLECTION });
    await respond(`/public/collections/${COLLECTION}`, {
      id: COLLECTION,
      name: 'De otra persona',
      description: 'SECRETO-descripcion',
    });
    await respond(`/public/collections/${COLLECTION}/items`, {
      items: [item()],
      nextCursor: null,
    });
    await respond('/platforms', platforms);
    expect(await shared).not.toMatch(SECRETS);
  });

  it('rellenar el alta de un ítem deja un borrador sin guardar nada', async () => {
    const { call, respond, http } = setup();
    const drafts = TestBed.inject(AgentDrafts);
    const result = call('fill_item_form', { collectionId: COLLECTION, title: 'Ico' });
    await respond(`/collections/${COLLECTION}`, { id: COLLECTION, typeId: 'videogames' });
    const pending = await vi.waitFor(() => {
      const found = drafts.pending();
      expect(found).not.toBeNull();
      return found!;
    });
    expect(pending.draft).toEqual({ form: 'item', collectionId: COLLECTION, title: 'Ico' });
    await vi.waitFor(() => {
      expect(TestBed.inject(Router).url).toBe(`/collections/${COLLECTION}/items/new`);
    });
    pending.done({ filled: ['title'], rejected: [] });

    expect(JSON.parse(await result)).toMatchObject({ filled: ['title'], saved: false });
    http.verify();
  });

  it('no se fía de la entrada: ids inventados y pantallas fuera de la lista se rechazan', async () => {
    const { call, http } = setup();
    for (const [name, input, field] of [
      ['search_my_items', { collectionId: '../me/profile' }, 'collectionId'],
      ['open_screen', { screen: 'account' }, 'screen'],
      ['open_screen', { screen: 'toString' }, 'screen'],
      ['open_screen', { screen: 'collection', collectionId: 'x/items/y' }, 'collectionId'],
      ['fill_wishlist_form', { title: 'x'.repeat(121) }, 'title'],
    ] as const) {
      expect(JSON.parse(await call(name, input))).toEqual({ error: 'invalid_input', field });
    }
    http.verify();
  });

  it('abre pantallas de la lista, con su id cuando la pantalla lo pide', async () => {
    const { call } = setup();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const expected: Record<string, string[]> = {
      home: ['/'],
      collections: ['/collections'],
      new_collection: ['/collections', 'new'],
      wishlist: ['/wishlist'],
      portal: ['/portal'],
      feed: ['/feed'],
      board: ['/board'],
      sets: ['/sets'],
      achievements: ['/achievements'],
      rules: ['/rules'],
      news: ['/news'],
      challenges: ['/challenges'],
      collection: ['/collections', COLLECTION],
      public_collection: ['/c', COLLECTION],
    };
    for (const [screenName, commands] of Object.entries(expected)) {
      const result = await call('open_screen', { screen: screenName, collectionId: COLLECTION });
      expect(JSON.parse(result)).toEqual({ opened: screenName });
      expect(navigate).toHaveBeenLastCalledWith(commands);
    }
  });

  it('lista los tipos de colección con sus clases y las plataformas', async () => {
    const { call, respond } = setup();
    const result = call('list_collection_types');
    await respond('/collection-types', {
      items: [
        {
          id: 'videogames',
          labelKey: 'tipo.videojuegos',
          kinds: [{ kind: 'game', labelKey: 'clase.juego' }],
        },
      ],
    });
    await respond('/platforms', platforms);
    expect(JSON.parse(await result)).toEqual({
      types: [
        {
          typeId: 'videogames',
          name: 'tipo.videojuegos',
          kinds: [{ kind: 'game', name: 'clase.juego' }],
        },
      ],
      platforms: [{ platformId: PS2, name: 'PlayStation 2' }],
    });
  });

  it('busca videojuegos en el catálogo con los nombres de sus plataformas', async () => {
    const { call, respond } = setup();
    const result = call('search_catalog', { typeId: 'videogames', text: 'ico' });
    await respond('/metadata/search', {
      items: [
        {
          provider: 'igdb',
          externalId: '1',
          title: 'Ico',
          releaseYear: 2001,
          platformIds: [PS2],
          coverUrl: 'https://img.example/ico.jpg',
        },
      ],
    });
    await respond('/platforms', platforms);
    expect(JSON.parse(await result)).toEqual({
      results: [
        {
          provider: 'igdb',
          externalId: '1',
          title: 'Ico',
          releaseYear: 2001,
          platforms: [{ platformId: PS2, name: 'PlayStation 2' }],
        },
      ],
    });
  });

  it('busca en los demás tipos con el buscador de obras', async () => {
    const { call, respond } = setup();
    const result = call('search_catalog', { typeId: 'books', text: 'dune' });
    await respond('/metadata/types/books/search', {
      items: [
        {
          provider: 'openlibrary',
          externalId: 'OL1',
          title: 'Dune',
          releaseYear: 1965,
          subtitle: 'Frank Herbert',
        },
      ],
    });
    expect(JSON.parse(await result)).toEqual({
      results: [
        {
          provider: 'openlibrary',
          externalId: 'OL1',
          title: 'Dune',
          releaseYear: 1965,
          subtitle: 'Frank Herbert',
        },
      ],
    });
  });
});
