import { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../shared-kernel/domain/result.js';
import type { MovieMetadataProvider } from '../application/ports/movie-metadata-provider.js';
import { MovieQuery, type MovieQueryInput } from '../domain/movie-query.js';

/** Datos que el proveedor bajo prueba conoce (fixtures o respuestas grabadas). */
export interface MovieProviderContractData {
  readonly knownQuery: MovieQueryInput;
  readonly knownExternalId: string;
  readonly knownTitle: string;
  readonly unknownQuery: MovieQueryInput;
  readonly unknownExternalId: string;
}

export interface MovieProviderContractSetup {
  readonly working: () => Promise<MovieMetadataProvider>;
  /** El mismo proveedor con el servicio caído (error de red, 5xx o respuesta inválida). */
  readonly failing: () => Promise<MovieMetadataProvider>;
}

/**
 * Contrato común de los proveedores de películas (Liskov): lo pasan el fake y cada adaptador
 * real (con respuestas grabadas, nunca contra el servicio).
 */
export function movieProviderContract(
  name: string,
  setup: MovieProviderContractSetup,
  data: MovieProviderContractData,
): void {
  describe(`MovieMetadataProvider (${name})`, () => {
    it('devuelve candidatos con id, título, año y enlace de atribución', async () => {
      const provider = await setup.working();
      const candidates = valueOf(await provider.search(query(data.knownQuery)));

      const known = candidates.find((candidate) => candidate.externalId === data.knownExternalId);
      expect(known?.title).toBe(data.knownTitle);
      for (const candidate of candidates) {
        expect(candidate.provider).toBe(provider.id);
        expect(candidate.externalId).not.toBe('');
        expect(candidate.sourceUrl).toMatch(/^https:\/\//);
        if (candidate.posterUrl !== null) expect(candidate.posterUrl).toMatch(/^https:\/\//);
      }
    });

    it('no devuelve más candidatos que el límite pedido', async () => {
      const provider = await setup.working();
      const candidates = valueOf(await provider.search(query({ ...data.knownQuery, limit: 1 })));
      expect(candidates.length).toBeLessThanOrEqual(1);
    });

    it('devuelve una lista vacía, no un error, si no hay resultados', async () => {
      const provider = await setup.working();
      expect(valueOf(await provider.search(query(data.unknownQuery)))).toEqual([]);
    });

    it('devuelve la ficha completa de una película por su id', async () => {
      const provider = await setup.working();
      const details = valueOf(await provider.getDetails(data.knownExternalId));

      expect(details?.provider).toBe(provider.id);
      expect(details?.externalId).toBe(data.knownExternalId);
      expect(details?.title).toBe(data.knownTitle);
      if (details?.releaseDate) expect(details.releaseDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('devuelve null, no un error, si la película no existe', async () => {
      const provider = await setup.working();
      expect(valueOf(await provider.getDetails(data.unknownExternalId))).toBeNull();
    });

    it('devuelve ExternalServiceUnavailable si el servicio falla', async () => {
      const provider = await setup.failing();

      const search = await provider.search(query(data.knownQuery));
      const details = await provider.getDetails(data.knownExternalId);

      expect(search.ok ? null : search.error).toBeInstanceOf(ExternalServiceUnavailableError);
      expect(details.ok ? null : details.error).toBeInstanceOf(ExternalServiceUnavailableError);
    });
  });
}

function query(input: MovieQueryInput): MovieQuery {
  const result = MovieQuery.create(input);
  if (!result.ok) throw new Error('Consulta de contrato no válida');
  return result.value;
}

function valueOf<T>(result: Result<T, unknown>): T {
  if (!result.ok) throw new Error('El proveedor devolvió un error inesperado');
  return result.value;
}
