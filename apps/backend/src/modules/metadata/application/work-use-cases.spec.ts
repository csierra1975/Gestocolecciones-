import {
  createAttributesValidator,
  createTypeRegistry,
  TypeRegistry,
  ValidateFieldValues,
  type CollectionTypeDefinition,
} from '../../type-system/index.js';
import { FakeLocalWorkCatalog } from '../testing/fake-local-work-catalog.js';
import { FakeWorkProvider } from '../testing/fake-work-provider.js';
import { BOOK_FIXTURES, SOMBRA_BOOKET } from '../testing/book.fixtures.js';
import { AMELIE, BLADE_RUNNER } from '../testing/movie.fixtures.js';
import { aWorkDescriber } from '../testing/work-describer.fixture.js';
import { GetWorkDetails } from './get-work-details.use-case.js';
import { SearchWorks } from './search-works.use-case.js';
import { WorkProviderRegistry } from './work-provider-registry.js';

const tmdb = () => new FakeWorkProvider(undefined, 'tmdb');
const registryOf = (...providers: FakeWorkProvider[]) =>
  new WorkProviderRegistry([{ typeId: 'movies', providers }]);

const searching = (
  registry: WorkProviderRegistry,
  local = new FakeLocalWorkCatalog(),
  types = createTypeRegistry(),
) =>
  new SearchWorks(
    registry,
    local,
    aWorkDescriber(types),
    new ValidateFieldValues(createAttributesValidator()),
  );

describe('SearchWorks', () => {
  it('responde desde el catálogo compartido sin llamar al proveedor si ya está', async () => {
    const provider = tmdb();
    const search = searching(registryOf(provider), new FakeLocalWorkCatalog([BLADE_RUNNER]));

    const result = await search.execute({ typeId: 'movies', text: 'Blade Runner' });

    expect(result.ok && result.value).toEqual({
      provider: 'tmdb',
      source: 'catalog',
      items: [expect.objectContaining({ externalId: BLADE_RUNNER.externalId, subtitle: null })],
    });
    expect(provider.calls).toEqual([]);
  });

  it('cita un solo proveedor: solo salen las fichas del mismo que la más parecida', async () => {
    const local = new FakeLocalWorkCatalog([
      BLADE_RUNNER,
      { ...BLADE_RUNNER, provider: 'otro', externalId: 'x1' },
    ]);

    const result = await searching(registryOf(tmdb()), local).execute({
      typeId: 'movies',
      text: 'blade runner',
    });

    expect(result.ok && result.value.items.map((w) => w.provider)).toEqual(['tmdb']);
  });

  it('pregunta al proveedor si el catálogo no tiene nada parecido', async () => {
    const provider = tmdb();
    const search = searching(registryOf(provider), new FakeLocalWorkCatalog([AMELIE]));

    const result = await search.execute({ typeId: 'movies', text: 'blade runner', limit: 5 });

    expect(result.ok && result.value.source).toBe('provider');
    expect(result.ok && result.value.items.map((m) => m.externalId)).toEqual(['78', '335984']);
    expect(provider.calls).toEqual(['search:movies|blade runner|*|5']);
  });

  it('compone el subtítulo y descarta los datos que no son del tipo', async () => {
    const odd = { ...AMELIE, facts: { ...AMELIE.facts, runtimeMinutes: -3, precio: 12 } };

    const result = await searching(registryOf(new FakeWorkProvider([odd], 'tmdb'))).execute({
      typeId: 'movies',
      text: 'amélie',
    });

    const [work] = result.ok ? result.value.items : [];
    expect(work?.subtitle).toBe('Le Fabuleux Destin d’Amélie Poulain');
    expect(Object.keys(work?.facts ?? {}).sort()).toEqual([
      'cast',
      'directors',
      'genres',
      'originalTitle',
    ]);
  });

  it('aplica los filtros del tipo y rechaza los que no declara o no encajan', async () => {
    const search = searching(registryOf(tmdb()));
    const by = (filters: Record<string, string>) =>
      search.execute({ typeId: 'movies', text: 'blade runner', filters });

    const found = await by({ year: '2017' });
    expect(found.ok && found.value.items.map((m) => m.externalId)).toEqual(['335984']);
    const wrong: Record<string, string>[] = [
      { year: '1500' },
      { year: 'abc' },
      { year: ' ' },
      { author: 'x' },
    ];
    for (const filters of wrong) {
      const rejected = await by(filters);
      expect(!rejected.ok && rejected.error.kind).toBe('validation');
    }
  });

  it('va directo al proveedor si se pide saltar el catálogo', async () => {
    const provider = tmdb();
    const search = searching(registryOf(provider), new FakeLocalWorkCatalog([BLADE_RUNNER]));

    const result = await search.execute({
      typeId: 'movies',
      text: 'Blade Runner',
      skipCatalog: true,
    });

    expect(result.ok && result.value.source).toBe('provider');
    expect(provider.calls).toHaveLength(1);
  });

  it('pregunta siempre fuera si en ese tipo el título no identifica la obra', async () => {
    const movies = createTypeRegistry().find('movies') as CollectionTypeDefinition;
    const types = new TypeRegistry().register({
      ...movies,
      work: { ...movies.work!, catalogMatch: 'identifier' },
    });
    const provider = tmdb();

    const result = await searching(
      registryOf(provider),
      new FakeLocalWorkCatalog([BLADE_RUNNER]),
      types,
    ).execute({ typeId: 'movies', text: 'Blade Runner' });

    expect(result.ok && result.value.source).toBe('provider');
  });

  describe('con un ISBN', () => {
    const books = (local: FakeLocalWorkCatalog) => {
      const provider = new FakeWorkProvider(BOOK_FIXTURES, 'openlibrary');
      const registry = new WorkProviderRegistry([{ typeId: 'books', providers: [provider] }]);
      return { provider, search: searching(registry, local) };
    };
    const owned = new FakeLocalWorkCatalog([SOMBRA_BOOKET], 'books');

    it('responde el catálogo si tiene esa edición, sin que los filtros la escondan', async () => {
      const { provider, search } = books(owned);

      const result = await search.execute({
        typeId: 'books',
        text: '978-84-08-16343-5',
        filters: { publisher: 'otra' },
      });

      expect(result.ok && result.value).toMatchObject({
        provider: 'openlibrary',
        source: 'catalog',
        items: [{ externalId: 'OL37070014M', subtitle: 'Carlos Ruiz Zafón · Booket' }],
      });
      expect(provider.calls).toEqual([]);
    });

    it('si no la tiene, o se pide, pregunta fuera por el ISBN-13', async () => {
      const { provider, search } = books(owned);

      await search.execute({ typeId: 'books', text: '84-08-04364-1' });
      await search.execute({ typeId: 'books', text: '8408163434', skipCatalog: true });

      expect(provider.calls).toEqual([
        'search:books|9788408043645|*|20',
        'search:books|9788408163435|*|20',
      ]);
    });

    it('por título sale todo, aunque alguien tenga ya una edición', async () => {
      const { search } = books(owned);

      const result = await search.execute({ typeId: 'books', text: 'la sombra del viento' });

      expect(result.ok && result.value.source).toBe('provider');
      expect(result.ok && result.value.items).toHaveLength(2);
    });
  });

  it('si el primer proveedor falla, responde el siguiente', async () => {
    const down = tmdb();
    down.failing = true;
    const backup = new FakeWorkProvider(undefined, 'respaldo');

    const result = await searching(registryOf(down, backup)).execute({
      typeId: 'movies',
      text: 'amélie',
    });

    expect(result.ok && result.value.provider).toBe('respaldo');
  });

  it('propaga la caída del proveedor, valida el texto y no conoce otros tipos', async () => {
    const provider = tmdb();
    provider.failing = true;
    const search = searching(registryOf(provider));

    const down = await search.execute({ typeId: 'movies', text: 'blade runner' });
    const invalid = await search.execute({ typeId: 'movies', text: 'x' });
    const other = await search.execute({ typeId: 'videogames', text: 'ico' });

    expect(down.ok ? null : down.error.kind).toBe('external_service_unavailable');
    expect(invalid.ok ? null : invalid.error.kind).toBe('validation');
    expect(other.ok ? null : other.error.code).toBe('metadata.type_unsupported');
  });
});

describe('GetWorkDetails', () => {
  const getting = (provider: FakeWorkProvider, local = new FakeLocalWorkCatalog()) =>
    new GetWorkDetails(registryOf(provider), local, aWorkDescriber());

  it('sale del catálogo compartido sin llamar al proveedor', async () => {
    const provider = tmdb();

    const result = await getting(provider, new FakeLocalWorkCatalog([AMELIE])).execute({
      typeId: 'movies',
      provider: 'tmdb',
      externalId: AMELIE.externalId,
    });

    expect(result).toEqual({
      ok: true,
      value: { ...AMELIE, subtitle: 'Le Fabuleux Destin d’Amélie Poulain' },
    });
    expect(provider.calls).toEqual([]);
  });

  it('pide la ficha al proveedor si no está catalogada', async () => {
    const provider = tmdb();

    const result = await getting(provider).execute({
      typeId: 'movies',
      provider: 'tmdb',
      externalId: AMELIE.externalId,
    });

    expect(result.ok && result.value.title).toBe(AMELIE.title);
    expect(provider.calls).toEqual([`details:${AMELIE.externalId}`]);
  });

  it('propaga la caída del proveedor', async () => {
    const provider = tmdb();
    provider.failing = true;

    const result = await getting(provider).execute({
      typeId: 'movies',
      provider: 'tmdb',
      externalId: '78',
    });

    expect(result.ok ? null : result.error.kind).toBe('external_service_unavailable');
  });

  it.each([
    [{ typeId: 'movies', provider: 'tmdb', externalId: '424242' }, 'work_not_found'],
    [{ typeId: 'movies', provider: 'igdb', externalId: '78' }, 'work_not_found'],
    [{ typeId: 'videogames', provider: 'tmdb', externalId: '78' }, 'metadata.type_unsupported'],
  ])('no encuentra lo que no existe o no es de ese tipo (%#)', async (input, code) => {
    const result = await getting(tmdb()).execute(input);

    expect(result.ok ? null : result.error.code).toBe(code);
  });
});

describe('WorkDescriber.catalogData', () => {
  it('guarda las mismas claves de siempre y pone a null lo que no se conoce', () => {
    expect(aWorkDescriber().catalogData('movies', BLADE_RUNNER)).toEqual({
      summary: BLADE_RUNNER.summary,
      releaseDate: '1982-06-25',
      genres: ['Ciencia ficción', 'Drama'],
      coverUrl: BLADE_RUNNER.coverUrl,
      originalTitle: null,
      runtimeMinutes: 117,
      directors: ['Ridley Scott'],
      cast: ['Harrison Ford', 'Rutger Hauer', 'Sean Young'],
    });
  });
});
