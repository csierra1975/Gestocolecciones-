import type { Result } from '../../../../shared-kernel/domain/result.js';

/** Juego encontrado en los proveedores de metadatos, sin puntuar. */
export interface FoundGame {
  readonly provider: string;
  readonly externalId: string;
  readonly title: string;
  readonly releaseYear: number | null;
  readonly platformIds: readonly string[];
  readonly coverUrl: string | null;
}

/** Búsqueda de juegos por título (y plataforma) en los proveedores de metadatos. */
export interface GameFinder {
  search(
    title: string,
    platformId: string | null,
  ): Promise<Result<readonly FoundGame[], 'unavailable'>>;
}

export const GAME_FINDER = Symbol('GameFinder');
