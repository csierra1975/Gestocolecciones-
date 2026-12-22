import type { AppConfig } from '../../../../config/env.schema.js';
import type { Clock } from '../../../../shared-kernel/application/ports/clock.js';
import type { RateLimiter } from '../../../../shared-kernel/application/ports/rate-limiter.js';
import type {
  MetadataProvider,
  ProviderCandidate,
  ProviderQuery,
} from '../../application/ports/metadata-provider.js';
import type { PlatformMapping } from '../../application/ports/platform-mapping.js';
import type { ProviderWork, ProviderWorkDetails } from '../../domain/work-metadata.js';
import type { WorkQuery } from '../../domain/work-query.js';
import { allowlistedFetch, type HttpFetch } from '../http/allowlisted-fetch.js';
import { CachedMetadataProvider } from '../resilience/cached-metadata-provider.js';
import { CircuitBreakerMetadataProvider } from '../resilience/circuit-breaker-metadata-provider.js';
import type { KeyValueCache } from '../resilience/key-value-cache.js';
import {
  RateLimitedMetadataProvider,
  type OutboundRateLimit,
} from '../resilience/rate-limited-metadata-provider.js';
import { RetryingMetadataProvider } from '../resilience/retrying-metadata-provider.js';

export const HTTP_TIMEOUT_MS = 5_000;

/** Lo que recibe la fábrica de un proveedor. */
export interface ProviderFactoryDeps {
  readonly config: AppConfig;
  /** `fetch` limitado a `apiHosts`. */
  readonly http: HttpFetch;
  readonly timeoutMs: number;
  readonly clock: Clock;
  readonly platforms: PlatformMapping;
}

/**
 * Todo lo que hace falta para enchufar un proveedor de metadatos (ADR 084). Su nombre, su
 * página y el aviso que exijan sus condiciones van en `METADATA_PROVIDERS` (contracts), que
 * también usa la interfaz.
 */
export interface ProviderDescriptor<
  Q extends ProviderQuery,
  C extends ProviderCandidate,
  D extends ProviderCandidate,
> {
  readonly id: string;
  /** Tipo de colección al que da obras. */
  readonly typeId: string;
  /** Únicos dominios a los que se permite llamar. */
  readonly apiHosts: readonly string[];
  /** Dominios de sus portadas: tienen que estar en el `img-src` de nginx. */
  readonly imageHosts: readonly string[];
  /** Límite de peticiones, compartido entre réplicas. */
  limits(config: AppConfig): OutboundRateLimit;
  /** Prefijo de sus claves de caché; cambia si cambia la forma de lo que se guarda. */
  readonly cacheNamespace?: string;
  /** Cuánto se guardan sus búsquedas, si sus condiciones piden más que lo habitual (6 h). */
  readonly searchCacheSeconds?: number;
  /** El adaptador sin decorar; `null` si falta su configuración. */
  create(deps: ProviderFactoryDeps): MetadataProvider<Q, C, D> | null;
}

/** Proveedor de un tipo que usa el contrato común de obra. */
export type WorkProviderDescriptor = ProviderDescriptor<
  WorkQuery,
  ProviderWork,
  ProviderWorkDetails
>;

export interface MountDeps extends Pick<ProviderFactoryDeps, 'config' | 'clock' | 'platforms'> {
  readonly limiter: RateLimiter;
  readonly cache: KeyValueCache;
}

/**
 * Proveedor con sus decoradores (ADR 006). De dentro a fuera: límites, reintentos, circuit
 * breaker y, por fuera, la caché, que evita todo lo demás cuando acierta. `null` si no está
 * configurado.
 */
export function mountProvider<
  Q extends ProviderQuery,
  C extends ProviderCandidate,
  D extends ProviderCandidate,
>(
  descriptor: ProviderDescriptor<Q, C, D>,
  { config, clock, platforms, limiter, cache }: MountDeps,
): MetadataProvider<Q, C, D> | null {
  const adapter = descriptor.create({
    config,
    clock,
    platforms,
    http: allowlistedFetch(descriptor.apiHosts),
    timeoutMs: HTTP_TIMEOUT_MS,
  });
  if (!adapter) return null;
  const limited = new RateLimitedMetadataProvider(adapter, limiter, descriptor.limits(config));
  const retrying = new RetryingMetadataProvider(limited, [200, 600]);
  const breaker = new CircuitBreakerMetadataProvider(retrying, clock, {
    failureThreshold: 5,
    openMs: 30_000,
  });
  return new CachedMetadataProvider(
    breaker,
    cache,
    { searchSeconds: descriptor.searchCacheSeconds ?? 6 * 3600, detailsSeconds: 24 * 3600 },
    descriptor.cacheNamespace,
  );
}
