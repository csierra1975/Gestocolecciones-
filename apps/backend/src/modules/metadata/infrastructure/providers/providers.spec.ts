import { readFileSync } from 'node:fs';
import { METADATA_PROVIDERS } from '@gestocolecciones/contracts';
import type { AppConfig } from '../../../../config/env.schema.js';
import { ok } from '../../../../shared-kernel/domain/result.js';
import { createTypeRegistry } from '../../../type-system/index.js';
import { WorkQuery } from '../../domain/work-query.js';
import { BLADE_RUNNER } from '../../testing/movie.fixtures.js';
import { FakeWorkProvider } from '../../testing/fake-work-provider.js';
import type { MountDeps, WorkProviderDescriptor } from './provider-descriptor.js';
import {
  createWorkProviderRegistry,
  GAME_PROVIDERS,
  PROVIDER_IDS,
  WORK_PROVIDERS,
} from './providers.js';

const DESCRIPTORS = [...GAME_PROVIDERS, ...WORK_PROVIDERS];

function deps(config: Partial<AppConfig> = {}) {
  const stored = new Map<string, string>();
  const mount: MountDeps = {
    config: {
      TMDB_LANGUAGE: 'es-ES',
      RAWG_MONTHLY_BUDGET: 100,
      CARDS_LANGUAGE: 'es',
      BOOKS_LANGUAGE: 'es',
      ...config,
    } as AppConfig,
    clock: { now: () => new Date('2026-12-21T12:00:00Z') },
    platforms: { toExternal: () => Promise.resolve(null), toInternal: () => Promise.resolve([]) },
    limiter: {
      hit: () => Promise.resolve({ allowed: true, remaining: 1, retryAfterMs: 0 }),
    },
    cache: {
      get: (key) => Promise.resolve(stored.get(key) ?? null),
      set: (key, value) => {
        stored.set(key, value);
        return Promise.resolve();
      },
    },
  };
  return { mount, stored };
}

describe('proveedores registrados', () => {
  it('cada uno tiene su atribución y un tipo de colección con obra', () => {
    const types = createTypeRegistry();
    for (const { id, typeId } of DESCRIPTORS) {
      expect(METADATA_PROVIDERS[id]?.siteUrl).toMatch(/^https:\/\//);
      expect(types.find(typeId)?.work).toBeDefined();
    }
    expect(PROVIDER_IDS.size).toBe(DESCRIPTORS.length);
  });

  it('nginx deja cargar las portadas de todos (img-src de la CSP)', () => {
    const template = readFileSync(
      new URL('../../../../../../frontend/nginx/default.conf.template', import.meta.url),
      'utf8',
    );
    const imgSrc = /img-src ([^;]+);/.exec(template)?.[1]?.split(' ') ?? [];

    for (const host of DESCRIPTORS.flatMap(({ imageHosts }) => imageHosts)) {
      expect(imgSrc).toContain(`https://${host}`);
    }
  });

  it('solo se crean si tienen su configuración', () => {
    const { mount } = deps();
    const http = () => Promise.reject(new Error('sin red'));
    const created = (config: Partial<AppConfig>) =>
      DESCRIPTORS.flatMap(
        (d) =>
          d.create({ ...mount, http, timeoutMs: 1, config: { ...mount.config, ...config } })?.id ??
          [],
      );

    expect(created({})).toEqual([]);
    expect(
      created({
        IGDB_CLIENT_ID: 'id',
        IGDB_CLIENT_SECRET: 'secret',
        RAWG_API_KEY: 'key',
        TMDB_API_TOKEN: 'token',
        CARDS_SEARCH_ENABLED: true,
        BOOKS_SEARCH_ENABLED: true,
      }),
    ).toEqual(['igdb', 'rawg', 'tmdb', 'tcgdex', 'scryfall', 'openlibrary']);
    for (const { limits } of DESCRIPTORS) expect(limits(mount.config).limit).toBeGreaterThan(0);
  });
});

describe('Open Library', () => {
  const books = WORK_PROVIDERS.find(({ id }) => id === 'openlibrary')!;

  it('solo con un contacto se identifica con él y pide más deprisa', async () => {
    const agents: (string | null)[] = [];
    const { mount } = deps({ BOOKS_SEARCH_ENABLED: true });
    for (const BOOKS_CONTACT of [undefined, 'admin@example.com']) {
      const config = { ...mount.config, BOOKS_CONTACT };
      const provider = books.create({
        ...mount,
        config,
        timeoutMs: 1_000,
        http: (_, init) => {
          agents.push(new Headers(init.headers).get('user-agent'));
          return Promise.resolve(Response.json({}));
        },
      });
      await provider?.getDetails('OL1M');
      expect(books.limits(config).limit).toBe(BOOKS_CONTACT ? 3 : 1);
    }
    expect(agents).toEqual([
      'collection-manager/1.0',
      'collection-manager/1.0 (admin@example.com)',
    ]);
  });
});

describe('createWorkProviderRegistry', () => {
  it('sin proveedor configurado, el tipo sigue registrado y responde not_configured', async () => {
    const registry = createWorkProviderRegistry(WORK_PROVIDERS, deps().mount);

    const details = await registry.chain('movies')?.provider('none')?.getDetails('78');

    expect(registry.typeIds).toEqual(['movies', 'pokemon_cards', 'magic_cards', 'books']);
    expect(details?.ok === false && details.error.code).toBe('metadata.not_configured');
    expect(registry.chain('videogames')).toBeUndefined();
  });

  it('monta los decoradores y guarda en caché con el prefijo del descriptor', async () => {
    const { mount, stored } = deps();
    const fake = new FakeWorkProvider(undefined, 'tmdb');
    const descriptor: WorkProviderDescriptor = { ...WORK_PROVIDERS[0]!, create: () => fake };
    const chain = createWorkProviderRegistry([descriptor], mount).chain('movies')!;
    const query = WorkQuery.create({ typeId: 'movies', text: 'blade runner', limit: 1 });
    if (!query.ok) throw new Error('consulta no válida');

    await chain.search(query.value);
    await chain.search(query.value);

    expect(fake.calls).toHaveLength(1);
    expect([...stored.keys()]).toEqual(['work:tmdb:search:movies|blade runner|*|1']);
    expect(await chain.provider('tmdb')?.getDetails('78')).toEqual(ok(BLADE_RUNNER));
  });
});
