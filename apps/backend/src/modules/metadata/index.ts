// API pública del módulo metadata: lo único que otros módulos pueden importar.
export { MetadataModule } from './metadata.module.js';
export { GetGameDetails } from './application/get-game-details.use-case.js';
export { SearchGames } from './application/search-games.use-case.js';
export {
  METADATA_PROVIDER_CHAIN,
  MetadataProviderChain,
} from './application/metadata-provider-chain.js';
export type { MetadataProvider } from './application/ports/metadata-provider.js';
export {
  catalogDataOf,
  type GameCandidate,
  type GameDetails,
  type MetadataProviderId,
} from './domain/game-metadata.js';
export { GameQuery, type GameQueryInput } from './domain/game-query.js';
export { TEXT_RECOGNIZER } from './application/ports/text-recognizer.js';
export { SPEECH_TRANSCRIBER } from './application/ports/speech-transcriber.js';
export { METADATA_OPERATIONS } from './interface/metadata.openapi.js';
export {
  GetWorkSnapshot,
  gameSnapshotSource,
  workSnapshotSource,
  type WorkSnapshot,
} from './application/get-work-snapshot.use-case.js';
export { WorkDescriber } from './application/work-describer.js';
export {
  WORK_PROVIDER_REGISTRY,
  WorkProviderRegistry,
} from './application/work-provider-registry.js';
export type { ProviderWorkDetails, WorkDetails } from './domain/work-metadata.js';
export { PROVIDER_IDS } from './infrastructure/providers/providers.js';
