import type { ProviderWork, ProviderWorkDetails } from '../../domain/work-metadata.js';
import type { WorkQuery } from '../../domain/work-query.js';
import type { MetadataProvider } from './metadata-provider.js';

/**
 * Proveedor de obras de cualquier tipo de colección (ADR 084). Contrato en
 * `testing/work-provider.contract.ts`.
 */
export type WorkProvider = MetadataProvider<WorkQuery, ProviderWork, ProviderWorkDetails>;
