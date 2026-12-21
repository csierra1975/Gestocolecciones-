import type { ExternalServiceUnavailableError } from '../../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../../shared-kernel/domain/result.js';
import { appMeter } from '../../../../shared-kernel/infrastructure/telemetry/telemetry.js';
import type {
  MetadataProvider,
  ProviderCandidate,
  ProviderQuery,
} from '../../application/ports/metadata-provider.js';
import type { GameCandidate, GameDetails } from '../../domain/game-metadata.js';
import type { GameQuery } from '../../domain/game-query.js';
import type { KeyValueCache } from './key-value-cache.js';

export interface CacheTtl {
  readonly searchSeconds: number;
  readonly detailsSeconds: number;
}

/**
 * Decorador de caché (ADR 028: caché acotada). Guarda solo respuestas correctas, también las
 * vacías, para no repetir llamadas con cuota; los errores nunca se cachean. Los aciertos y
 * fallos se cuentan en `gesto.metadata.cache.lookups`.
 */
export class CachedMetadataProvider<
  Q extends ProviderQuery = GameQuery,
  C extends ProviderCandidate = GameCandidate,
  D extends ProviderCandidate = GameDetails,
> implements MetadataProvider<Q, C, D> {
  private readonly lookups = appMeter().createCounter('gesto.metadata.cache.lookups', {
    description: 'Consultas a la caché de los proveedores de metadatos, con acierto o sin él',
  });

  constructor(
    private readonly inner: MetadataProvider<Q, C, D>,
    private readonly cache: KeyValueCache,
    private readonly ttl: CacheTtl,
    /** Prefijo de las claves; por defecto, el id del proveedor. */
    private readonly namespace: string = inner.id,
  ) {}

  get id(): string {
    return this.inner.id;
  }

  search(query: Q): Promise<Result<readonly C[], ExternalServiceUnavailableError>> {
    return this.cached(
      'search',
      `${this.namespace}:search:${query.cacheKey}`,
      this.ttl.searchSeconds,
      () => this.inner.search(query),
    );
  }

  getDetails(externalId: string): Promise<Result<D | null, ExternalServiceUnavailableError>> {
    return this.cached(
      'details',
      `${this.namespace}:details:${externalId}`,
      this.ttl.detailsSeconds,
      () => this.inner.getDetails(externalId),
    );
  }

  private async cached<T>(
    operation: 'search' | 'details',
    key: string,
    ttlSeconds: number,
    load: () => Promise<Result<T, ExternalServiceUnavailableError>>,
  ): Promise<Result<T, ExternalServiceUnavailableError>> {
    const hit = await this.cache.get(key);
    this.lookups.add(1, {
      provider: this.id,
      operation,
      result: hit === null ? 'miss' : 'hit',
    });
    if (hit !== null) return ok(JSON.parse(hit) as T);
    const result = await load();
    if (result.ok) await this.cache.set(key, JSON.stringify(result.value), ttlSeconds);
    return result;
  }
}
