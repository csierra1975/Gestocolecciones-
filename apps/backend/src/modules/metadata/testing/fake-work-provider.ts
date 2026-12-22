import { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { WorkProvider } from '../application/ports/work-provider.js';
import {
  matchesFilters,
  toProviderWork,
  type ProviderWork,
  type ProviderWorkDetails,
} from '../domain/work-metadata.js';
import type { WorkQuery } from '../domain/work-query.js';
import { MOVIE_FIXTURES } from './movie.fixtures.js';

/**
 * Proveedor de obras en memoria para tests y e2e: busca por subcadena del título (sin
 * mayúsculas) o por ISBN exacto, y aplica los filtros. `failing = true` simula que el servicio está caído.
 */
export class FakeWorkProvider implements WorkProvider {
  failing = false;
  /** Llamadas recibidas, para comprobar que el catálogo local evita gastar cuota. */
  readonly calls: string[] = [];

  constructor(
    private readonly works: readonly ProviderWorkDetails[] = MOVIE_FIXTURES,
    readonly id = 'fake-works',
  ) {}

  search(
    query: WorkQuery,
  ): Promise<Result<readonly ProviderWork[], ExternalServiceUnavailableError>> {
    this.calls.push(`search:${query.cacheKey}`);
    if (this.failing) return Promise.resolve(err(new ExternalServiceUnavailableError(this.id)));
    const text = query.text.toLowerCase();
    const found = this.works
      .filter(
        (work) => work.title.toLowerCase().includes(text) || work.facts['isbn13'] === query.text,
      )
      .filter((work) => matchesFilters(work, query.filters))
      .slice(0, query.limit)
      .map((work) => toProviderWork({ ...work, provider: this.id }));
    return Promise.resolve(ok(found));
  }

  getDetails(
    externalId: string,
  ): Promise<Result<ProviderWorkDetails | null, ExternalServiceUnavailableError>> {
    this.calls.push(`details:${externalId}`);
    if (this.failing) return Promise.resolve(err(new ExternalServiceUnavailableError(this.id)));
    const work = this.works.find((candidate) => candidate.externalId === externalId);
    return Promise.resolve(ok(work ? { ...work, provider: this.id } : null));
  }
}
