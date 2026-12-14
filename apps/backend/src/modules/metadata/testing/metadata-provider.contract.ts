import { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../shared-kernel/domain/result.js';
import type { MetadataProvider } from '../application/ports/metadata-provider.js';
import { GameQuery, type GameQueryInput } from '../domain/game-query.js';

/** Datos que el proveedor bajo prueba conoce (fixtures o respuestas grabadas). */
export interface MetadataProviderContractData {
  /** Búsqueda que devuelve, entre otros, el juego conocido. */
  readonly knownQuery: GameQueryInput;
  readonly knownExternalId: string;
  readonly knownTitle: string;
  /** Búsqueda sin resultados. */
  readonly unknownQuery: GameQueryInput;
  /** Id que no existe en el proveedor. */
  readonly unknownExternalId: string;
}

export interface MetadataProviderContractSetup {
  /** Proveedor que responde con normalidad. */
  readonly working: () => Promise<MetadataProvider>;
  /** El mismo proveedor con el servicio caído (error de red, 5xx o respuesta inválida). */
  readonly failing: () => Promise<MetadataProvider>;
}

/**
 * Contrato común de MetadataProvider (Liskov): lo pasan el fake y cada adaptador real (con
 * respuestas grabadas, nunca contra el servicio). Así los casos de uso y los decoradores
 * pueden tratar a cualquier proveedor igual.
 */
export function metadataProviderContract(
  name: string,
  setup: MetadataProviderContractSetup,
  data: MetadataProviderContractData,
): void {
  describe(`MetadataProvider (${name})`, () => {
    it('devuelve candidatos con id, título, plataformas y enlace de atribución', async () => {
      const provider = await setup.working();
      const candidates = valueOf(await provider.search(query(data.knownQuery)));

      const known = candidates.find((candidate) => candidate.externalId === data.knownExternalId);
      expect(known).toBeDefined();
      expect(known?.title).toBe(data.knownTitle);
      for (const candidate of candidates) {
        expect(candidate.provider).toBe(provider.id);
        expect(candidate.externalId).not.toBe('');
        expect(candidate.title).not.toBe('');
        expect(Array.isArray(candidate.platformIds)).toBe(true);
        expect(candidate.sourceUrl).toMatch(/^https:\/\//);
        if (candidate.coverUrl !== null) expect(candidate.coverUrl).toMatch(/^https:\/\//);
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

    it('devuelve la ficha completa de un juego por su id', async () => {
      const provider = await setup.working();
      const details = valueOf(await provider.getDetails(data.knownExternalId));

      expect(details).not.toBeNull();
      expect(details?.provider).toBe(provider.id);
      expect(details?.externalId).toBe(data.knownExternalId);
      expect(details?.title).toBe(data.knownTitle);
      expect(details?.sourceUrl).toMatch(/^https:\/\//);
      if (details?.releaseDate) expect(details.releaseDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('devuelve null, no un error, si el juego no existe', async () => {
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

function query(input: GameQueryInput): GameQuery {
  const result = GameQuery.create(input);
  if (!result.ok) throw new Error('Consulta de contrato no válida');
  return result.value;
}

function valueOf<T>(result: Result<T, unknown>): T {
  if (!result.ok) throw new Error('El proveedor devolvió un error inesperado');
  return result.value;
}
