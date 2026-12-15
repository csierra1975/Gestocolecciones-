import { IMPORT_MAX_CANDIDATES } from '@gestocolecciones/contracts';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { RowIdentification } from '../domain/import-job.js';
import type { ImportCandidate, ImportRowState } from '../domain/import-row.js';
import { titleSimilarity } from '../domain/text-normalization.js';
import type { BarcodeIndex } from './ports/barcode-index.js';
import type { FoundGame, GameFinder } from './ports/game-finder.js';
import type { ImportJobRepository } from './ports/import-job-repository.js';

/** Las fichas de los proveedores son de juegos: consolas y accesorios se dan de alta a mano. */
const SEARCHABLE_KINDS = new Set(['game']);
/** Penalización de un candidato que no salió en la plataforma de la fila. */
const OTHER_PLATFORM_FACTOR = 0.7;
/** Cada cuántas filas se guarda el progreso (lo que ve la persona mientras espera). */
const SAVE_EVERY = 10;

/**
 * Segundo plano: identifica cada fila pendiente con una cadena de estrategias (Chain of
 * Responsibility): índice propio de códigos de barras y, si no, búsqueda por título y
 * plataforma en los proveedores de metadatos. Si se interrumpe, al repetirse sigue por donde
 * iba (las filas ya identificadas no vuelven a buscarse).
 */
export class IdentifyImport {
  constructor(
    private readonly jobs: ImportJobRepository,
    private readonly barcodes: BarcodeIndex,
    private readonly games: GameFinder,
    private readonly clock: Clock,
  ) {}

  async execute(importId: string): Promise<void> {
    const job = await this.jobs.findById(importId);
    if (job?.status !== 'identifying') return;
    let sinceSave = 0;
    for (const row of job.pendingRows()) {
      job.identify(row.line, await this.identifyRow(row), this.clock.now());
      if (++sinceSave >= SAVE_EVERY) {
        await this.jobs.save(job);
        sinceSave = 0;
      }
    }
    job.finishIdentification(this.clock.now());
    await this.jobs.save(job);
  }

  private async identifyRow(row: ImportRowState): Promise<RowIdentification> {
    const { barcode, title, platformId, kind } = row.values;
    if (barcode) {
      const known = await this.barcodes.find(barcode);
      if (known) {
        return {
          candidates: [
            {
              provider: known.provider,
              externalId: known.externalId,
              title: known.title,
              releaseYear: null,
              platformIds: known.platformId ? [known.platformId] : [],
              coverUrl: null,
              score: 1,
            },
          ],
          title: known.title,
          ...(known.platformId ? { platformId: known.platformId } : {}),
        };
      }
    }
    if (!SEARCHABLE_KINDS.has(kind)) return { candidates: [], unmatchedReason: 'not_searchable' };
    if (!title) return { candidates: [], unmatchedReason: 'not_found' };
    let found = await this.games.search(title, platformId);
    // Los proveedores no siempre conocen la plataforma de una edición: se prueba sin ella.
    if (found.ok && found.value.length === 0 && platformId) {
      found = await this.games.search(title, null);
    }
    if (!found.ok) return { candidates: [], unmatchedReason: 'unavailable' };
    const candidates = scoreCandidates(found.value, title, platformId);
    return candidates.length > 0
      ? { candidates }
      : { candidates: [], unmatchedReason: 'not_found' };
  }
}

/** Puntúa y ordena los candidatos: parecido del título y coincidencia de plataforma. */
export function scoreCandidates(
  games: readonly FoundGame[],
  title: string,
  platformId: string | null,
): ImportCandidate[] {
  return games
    .map((game) => {
      const otherPlatform =
        platformId !== null &&
        game.platformIds.length > 0 &&
        !game.platformIds.includes(platformId);
      const score =
        titleSimilarity(title, game.title) * (otherPlatform ? OTHER_PLATFORM_FACTOR : 1);
      return {
        ...game,
        platformIds: [...game.platformIds],
        score: Math.round(score * 1000) / 1000,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, IMPORT_MAX_CANDIDATES);
}
