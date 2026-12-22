import type { GameCandidate, GameDetails } from '../domain/game-metadata.js';
import type { GameQuery } from '../domain/game-query.js';
import { filterByTags } from '../domain/game-tags.js';
import { ProviderChain } from './provider-chain.js';

/**
 * Cadena de proveedores de juegos: IGDB primero y RAWG de respaldo. Solo quedan los candidatos
 * que tienen todas las etiquetas de la consulta, hasta `query.limit`. Cada proveedor etiqueta a
 * su manera, así que si con ellas no queda ningún juego se prueba el siguiente (ADR 080).
 */
export class MetadataProviderChain extends ProviderChain<GameQuery, GameCandidate, GameDetails> {
  protected override refine(items: readonly GameCandidate[], { tags, limit }: GameQuery) {
    return { items: filterByTags(items, tags, limit), tryNextIfEmpty: tags.length > 0 };
  }
}

export const METADATA_PROVIDER_CHAIN = Symbol('MetadataProviderChain');
