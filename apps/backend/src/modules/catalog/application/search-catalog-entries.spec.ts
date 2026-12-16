import { CatalogEntry } from '../domain/catalog-entry.js';
import { InMemoryCatalogEntryRepository } from '../testing/in-memory-catalog-entry-repository.js';
import {
  FindCatalogEntryByExternalRef,
  SearchCatalogEntries,
} from './search-catalog-entries.use-case.js';

const entry = (id: string, title: string, externalId: string) =>
  CatalogEntry.restore({
    id,
    typeId: 'videogames',
    kind: 'game',
    title,
    data: {},
    externalRefs: [{ provider: 'igdb', externalId, url: null }],
    fetchedAt: null,
  });

describe('SearchCatalogEntries', () => {
  const repo = new InMemoryCatalogEntryRepository();
  repo.entries.set('e1', entry('e1', 'Shadow of the Colossus', '1972'));
  repo.entries.set('e2', entry('e2', 'Super Mario Galaxy', '3003'));
  const search = new SearchCatalogEntries(repo);

  it('normaliza el título leído y exige un parecido alto', async () => {
    const found = await search.execute({
      typeId: 'videogames',
      title: 'SHADOW OF THE COLOSSUS',
      limit: 5,
    });
    const other = await search.execute({
      typeId: 'videogames',
      title: 'Super Mario Odyssey',
      limit: 5,
    });

    expect(found.map((e) => e.id)).toEqual(['e1']);
    expect(other).toEqual([]);
  });

  it('no busca con menos de dos caracteres útiles', async () => {
    expect(await search.execute({ typeId: 'videogames', title: '¡!', limit: 5 })).toEqual([]);
  });

  it('encuentra la ficha por su id en el proveedor', async () => {
    const find = new FindCatalogEntryByExternalRef(repo);
    expect((await find.execute({ provider: 'igdb', externalId: '1972' }))?.id).toBe('e1');
    expect(await find.execute({ provider: 'rawg', externalId: '1972' })).toBeNull();
  });
});
