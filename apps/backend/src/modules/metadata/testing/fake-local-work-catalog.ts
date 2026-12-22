import type { LocalWorkCatalog } from '../application/ports/local-work-catalog.js';
import {
  matchesFilters,
  toProviderWork,
  type ProviderWork,
  type ProviderWorkDetails,
} from '../domain/work-metadata.js';
import type { WorkIdentifier } from '../domain/work-identifier.js';
import type { WorkQuery } from '../domain/work-query.js';

/** Catálogo local de obras de un tipo en memoria: busca por título exacto (sin mayúsculas). */
export class FakeLocalWorkCatalog implements LocalWorkCatalog {
  constructor(
    private readonly works: readonly ProviderWorkDetails[] = [],
    private readonly typeId = 'movies',
  ) {}

  search(query: WorkQuery): Promise<readonly ProviderWork[]> {
    if (query.typeId !== this.typeId) return Promise.resolve([]);
    const wanted = query.text.toLowerCase();
    return Promise.resolve(
      this.works
        .filter((work) => work.title.toLowerCase() === wanted)
        .filter((work) => matchesFilters(work, query.filters))
        .slice(0, query.limit)
        .map(toProviderWork),
    );
  }

  findByIdentifier(
    typeId: string,
    { scheme, value }: WorkIdentifier,
    limit: number,
  ): Promise<readonly ProviderWork[]> {
    return Promise.resolve(
      this.works
        .filter((work) => typeId === this.typeId && work.facts[scheme] === value)
        .slice(0, limit)
        .map(toProviderWork),
    );
  }

  details(
    typeId: string,
    provider: string,
    externalId: string,
  ): Promise<ProviderWorkDetails | null> {
    const found = this.works.find((w) => w.provider === provider && w.externalId === externalId);
    return Promise.resolve(typeId === this.typeId ? (found ?? null) : null);
  }
}
