import type { GameCandidate, GameDetails } from '../../domain/game-metadata.js';

/** Juego del catálogo compartido. */
export interface LocalGameCandidate extends GameCandidate {
  /**
   * `false` en las fichas guardadas antes de las etiquetas (ADR 073) y aún sin refrescar: solo
   * se conocen sus géneros, así que no tener una etiqueta no significa que el juego no la tenga.
   */
  readonly tagsComplete: boolean;
}

/**
 * Fichas de juegos que ya están en nuestro catálogo compartido (alguien los dio de alta antes).
 * Se consultan antes que los proveedores externos para no gastar su cuota.
 */
export interface LocalGameCatalog {
  /** Juegos ya catalogados cuyo título se parece mucho al buscado. */
  search(
    title: string,
    platformId: string | null,
    limit: number,
  ): Promise<readonly LocalGameCandidate[]>;
  /** La ficha ya catalogada de un juego de un proveedor, si existe. */
  details(provider: string, externalId: string): Promise<GameDetails | null>;
}

export const LOCAL_GAME_CATALOG = Symbol('LocalGameCatalog');
