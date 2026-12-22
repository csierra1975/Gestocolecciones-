import {
  NotFoundError,
  type ExternalServiceUnavailableError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { catalogDataOf } from '../domain/game-metadata.js';
import type { GetGameDetails } from './get-game-details.use-case.js';
import type { GetWorkDetails } from './get-work-details.use-case.js';
import type { WorkDescriber } from './work-describer.js';

/** Una obra tal como la da un proveedor, lista para la ficha compartida (ADR 005). */
export interface WorkSnapshot {
  readonly provider: string;
  readonly externalId: string;
  readonly title: string;
  /** Página de la obra en el proveedor (atribución). */
  readonly url: string;
  readonly data: Readonly<Record<string, unknown>>;
}

type SnapshotResult = Result<WorkSnapshot, NotFoundError | ExternalServiceUnavailableError>;

/** Metadatos de las obras de un tipo de colección. Un tipo nuevo registra el suyo. */
export interface WorkSnapshotSource {
  readonly typeId: string;
  fetch(provider: string, externalId: string): Promise<SnapshotResult>;
}

export interface GetWorkSnapshotInput {
  readonly typeId: string;
  readonly provider: string;
  readonly externalId: string;
}

/**
 * Ficha de una obra elegida en el alta asistida, sea del tipo que sea: cada tipo de colección
 * registra su fuente (los juegos, la suya; los demás, `workSnapshotSource`). Un tipo sin fuente no
 * tiene alta asistida.
 */
export class GetWorkSnapshot {
  private readonly sources: ReadonlyMap<string, WorkSnapshotSource>;

  constructor(sources: readonly WorkSnapshotSource[]) {
    this.sources = new Map(sources.map((source) => [source.typeId, source]));
  }

  execute(input: GetWorkSnapshotInput): Promise<SnapshotResult> {
    const source = this.sources.get(input.typeId);
    if (!source) return Promise.resolve(err(new NotFoundError('metadata.type_unsupported')));
    return source.fetch(input.provider, input.externalId);
  }
}

/** Fuente de los videojuegos. */
export function gameSnapshotSource(
  typeId: string,
  details: Pick<GetGameDetails, 'execute'>,
): WorkSnapshotSource {
  return {
    typeId,
    fetch: async (provider, externalId) => {
      const game = await details.execute({ provider, externalId });
      if (!game.ok) return game;
      const { title, sourceUrl } = game.value;
      return ok({
        provider: game.value.provider,
        externalId: game.value.externalId,
        title,
        url: sourceUrl,
        data: catalogDataOf(game.value),
      });
    },
  };
}

/** Fuente de un tipo con el contrato común de obra (ADR 084). */
export function workSnapshotSource(
  typeId: string,
  details: Pick<GetWorkDetails, 'execute'>,
  describer: Pick<WorkDescriber, 'catalogData'>,
): WorkSnapshotSource {
  return {
    typeId,
    fetch: async (provider, externalId) => {
      const work = await details.execute({ typeId, provider, externalId });
      if (!work.ok) return work;
      return ok({
        provider: work.value.provider,
        externalId: work.value.externalId,
        title: work.value.title,
        url: work.value.sourceUrl,
        data: describer.catalogData(typeId, work.value),
      });
    },
  };
}
