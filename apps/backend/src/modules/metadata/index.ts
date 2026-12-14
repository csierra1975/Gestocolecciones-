// API pública del módulo metadata: lo único que otros módulos pueden importar.
export { METADATA_PROVIDER, type MetadataProvider } from './application/ports/metadata-provider.js';
export type { GameCandidate, GameDetails, MetadataProviderId } from './domain/game-metadata.js';
export { GameQuery, type GameQueryInput } from './domain/game-query.js';
