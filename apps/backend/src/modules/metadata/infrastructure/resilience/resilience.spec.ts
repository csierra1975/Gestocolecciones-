import { FixedClock } from '../../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryRateLimiter } from '../../../../shared-kernel/testing/in-memory-rate-limiter.js';
import { GameQuery } from '../../domain/game-query.js';
import { FakeMetadataProvider } from '../../testing/fake-metadata-provider.js';
import { metadataProviderContract } from '../../testing/metadata-provider.contract.js';
import { SHADOW_OF_THE_COLOSSUS } from '../../testing/game.fixtures.js';
import { CachedMetadataProvider } from './cached-metadata-provider.js';
import { CircuitBreakerMetadataProvider } from './circuit-breaker-metadata-provider.js';
import { InMemoryKeyValueCache } from './key-value-cache.js';
import { RateLimitedMetadataProvider, type Sleep } from './rate-limited-metadata-provider.js';
import { RetryingMetadataProvider } from './retrying-metadata-provider.js';
import { UnconfiguredMetadataProvider } from './unconfigured-metadata-provider.js';

const colossus = (() => {
  const result = GameQuery.create({ text: 'colossus' });
  if (!result.ok) throw new Error('consulta no válida');
  return result.value;
})();

const TTL = { searchSeconds: 60, detailsSeconds: 60 };
const noSleep: Sleep = () => Promise.resolve();

function failing(): FakeMetadataProvider {
  const provider = new FakeMetadataProvider();
  provider.failing = true;
  return provider;
}

/** La cadena completa, tal como la compone el módulo, sigue cumpliendo el contrato. */
function decorated(inner: FakeMetadataProvider) {
  const clock = new FixedClock();
  const limited = new RateLimitedMetadataProvider(
    inner,
    new InMemoryRateLimiter(clock),
    { limit: 100, windowMs: 1_000, maxConcurrent: 8, maxWaitMs: 1_000 },
    noSleep,
  );
  const breaker = new CircuitBreakerMetadataProvider(
    new RetryingMetadataProvider(limited, [1], noSleep),
    clock,
    { failureThreshold: 5, openMs: 30_000 },
  );
  return new CachedMetadataProvider(breaker, new InMemoryKeyValueCache(), TTL);
}

metadataProviderContract(
  'fake con caché, límites, reintentos y circuit breaker',
  {
    working: () => Promise.resolve(decorated(new FakeMetadataProvider())),
    failing: () => Promise.resolve(decorated(failing())),
  },
  {
    knownQuery: { text: 'colossus' },
    knownExternalId: SHADOW_OF_THE_COLOSSUS.externalId,
    knownTitle: SHADOW_OF_THE_COLOSSUS.title,
    unknownQuery: { text: 'juego que no existe' },
    unknownExternalId: '999999',
  },
);

describe('CachedMetadataProvider', () => {
  it('sirve de la caché las búsquedas y fichas repetidas, también las vacías', async () => {
    const inner = new FakeMetadataProvider();
    const cached = new CachedMetadataProvider(inner, new InMemoryKeyValueCache(), TTL);

    const first = await cached.search(colossus);
    const second = await cached.search(colossus);
    await cached.getDetails('999999');
    await cached.getDetails('999999');

    expect(second).toEqual(first);
    expect(inner.calls).toEqual(['search:colossus|*|10', 'details:999999']);
  });

  it('no guarda los errores', async () => {
    const inner = failing();
    const cache = new InMemoryKeyValueCache();
    const cached = new CachedMetadataProvider(inner, cache, TTL);

    await cached.search(colossus);
    inner.failing = false;
    const result = await cached.search(colossus);

    expect(result.ok).toBe(true);
    expect(inner.calls).toHaveLength(2);
  });
});

describe('RateLimitedMetadataProvider', () => {
  it('espera a la siguiente ventana cuando se agota el cupo', async () => {
    const clock = new FixedClock();
    const waits: number[] = [];
    const sleep: Sleep = (ms) => {
      waits.push(ms);
      clock.advance(ms);
      return Promise.resolve();
    };
    const inner = new FakeMetadataProvider();
    const limited = new RateLimitedMetadataProvider(
      inner,
      new InMemoryRateLimiter(clock),
      { limit: 2, windowMs: 1_000, maxConcurrent: 8, maxWaitMs: 2_000 },
      sleep,
    );

    for (let i = 0; i < 3; i++) await limited.search(colossus);

    expect(inner.calls).toHaveLength(3);
    expect(waits).toHaveLength(1);
  });

  it('se rinde con metadata.rate_limited si la espera supera el máximo', async () => {
    const clock = new FixedClock();
    const limited = new RateLimitedMetadataProvider(
      new FakeMetadataProvider(),
      new InMemoryRateLimiter(clock),
      { limit: 1, windowMs: 60_000, maxConcurrent: 8, maxWaitMs: 1_000 },
      noSleep,
    );

    await limited.search(colossus);
    const result = await limited.search(colossus);

    expect(result.ok ? null : result.error.code).toBe('metadata.rate_limited');
  });

  it('no deja más peticiones abiertas que el máximo', async () => {
    let open = 0;
    let maxOpen = 0;
    const releases: (() => void)[] = [];
    const inner = new FakeMetadataProvider();
    const slow = Object.assign(Object.create(inner) as FakeMetadataProvider, {
      search: async (query: GameQuery) => {
        open++;
        maxOpen = Math.max(maxOpen, open);
        await new Promise<void>((resolve) => releases.push(resolve));
        open--;
        return inner.search(query);
      },
    });
    const limited = new RateLimitedMetadataProvider(
      slow,
      new InMemoryRateLimiter(new FixedClock()),
      { limit: 100, windowMs: 1_000, maxConcurrent: 2, maxWaitMs: 1_000 },
      noSleep,
    );

    const all = Promise.all([1, 2, 3, 4].map(() => limited.search(colossus)));
    while (inner.calls.length < 4) {
      await new Promise((resolve) => setImmediate(resolve));
      releases.shift()?.();
    }
    await all;

    expect(maxOpen).toBe(2);
  });
});

describe('RetryingMetadataProvider', () => {
  it('reintenta los fallos transitorios con la espera configurada', async () => {
    const inner = failing();
    const waits: number[] = [];
    const retrying = new RetryingMetadataProvider(inner, [200, 600], (ms) => {
      waits.push(ms);
      inner.failing = waits.length < 2;
      return Promise.resolve();
    });

    const result = await retrying.search(colossus);

    expect(result.ok).toBe(true);
    expect(waits).toEqual([200, 600]);
    expect(inner.calls).toHaveLength(3);
  });

  it('no reintenta si el límite o el circuito lo impiden', async () => {
    const limited = new RateLimitedMetadataProvider(
      new FakeMetadataProvider(),
      new InMemoryRateLimiter(new FixedClock()),
      { limit: 0, windowMs: 60_000, maxConcurrent: 1, maxWaitMs: 0 },
      noSleep,
    );
    const waits: number[] = [];
    const retrying = new RetryingMetadataProvider(limited, [200], (ms) => {
      waits.push(ms);
      return Promise.resolve();
    });

    const result = await retrying.search(colossus);

    expect(result.ok ? null : result.error.code).toBe('metadata.rate_limited');
    expect(waits).toEqual([]);
  });
});

describe('CircuitBreakerMetadataProvider', () => {
  it('se abre tras varios fallos, responde al momento y prueba de nuevo pasado el tiempo', async () => {
    const clock = new FixedClock();
    const inner = failing();
    const breaker = new CircuitBreakerMetadataProvider(inner, clock, {
      failureThreshold: 2,
      openMs: 30_000,
    });

    await breaker.search(colossus);
    await breaker.search(colossus);
    const rejected = await breaker.search(colossus);

    expect(breaker.currentState).toBe('open');
    expect(rejected.ok ? null : rejected.error.code).toBe('metadata.circuit_open');
    expect(inner.calls).toHaveLength(2);

    clock.advance(30_000);
    inner.failing = false;
    const trial = await breaker.search(colossus);

    expect(trial.ok).toBe(true);
    expect(breaker.currentState).toBe('closed');
  });

  it('vuelve a abrirse si la petición de prueba falla', async () => {
    const clock = new FixedClock();
    const breaker = new CircuitBreakerMetadataProvider(failing(), clock, {
      failureThreshold: 1,
      openMs: 1_000,
    });

    await breaker.search(colossus);
    clock.advance(1_000);
    await breaker.getDetails('1');

    expect(breaker.currentState).toBe('open');
  });
});

describe('UnconfiguredMetadataProvider', () => {
  it('responde metadata.not_configured', async () => {
    const provider = new UnconfiguredMetadataProvider();
    const search = await provider.search();
    const details = await provider.getDetails();
    expect(search.ok ? null : search.error.code).toBe('metadata.not_configured');
    expect(details.ok ? null : details.error.code).toBe('metadata.not_configured');
  });
});
