import * as z from 'zod';
import {
  releaseYearOf,
  type CatalogEntry,
  type FindCatalogEntriesByIdentifier,
  type FindCatalogEntryByExternalRef,
  type SearchCatalogEntries,
} from '../../../catalog/index.js';
import type { ReadWorkFacts } from '../../../type-system/index.js';
import type { LocalWorkCatalog } from '../../application/ports/local-work-catalog.js';
import {
  matchesFilters,
  toProviderWork,
  type ProviderWork,
  type ProviderWorkDetails,
} from '../../domain/work-metadata.js';
import type { WorkIdentifier } from '../../domain/work-identifier.js';
import type { WorkQuery } from '../../domain/work-query.js';

/** Datos comunes a las fichas de cualquier tipo; lo que falte o no encaje se lee con defectos. */
const commonDataSchema = z.object({
  summary: z.string().nullable().catch(null),
  releaseDate: z.iso.date().nullable().catch(null),
  coverUrl: z.url().nullable().catch(null),
});

/**
 * Obras del catálogo compartido (módulo catalog) con el mismo formato que da el proveedor,
 * citando al proveedor del que salieron los datos (ADR 084).
 */
export class CatalogLocalWorks implements LocalWorkCatalog {
  constructor(
    private readonly searchEntries: Pick<SearchCatalogEntries, 'execute'>,
    private readonly findEntry: Pick<FindCatalogEntryByExternalRef, 'execute'>,
    private readonly findByIdentity: Pick<FindCatalogEntriesByIdentifier, 'execute'>,
    private readonly readFacts: Pick<ReadWorkFacts, 'execute'>,
  ) {}

  async search({ typeId, text, filters, limit }: WorkQuery): Promise<readonly ProviderWork[]> {
    const entries = await this.searchEntries.execute({ typeId, title: text, limit });
    return this.toWorks(entries).filter((work) => matchesFilters(work, filters));
  }

  async findByIdentifier(
    typeId: string,
    identifier: WorkIdentifier,
    limit: number,
  ): Promise<readonly ProviderWork[]> {
    return this.toWorks(await this.findByIdentity.execute({ typeId, ...identifier, limit }));
  }

  async details(
    typeId: string,
    provider: string,
    externalId: string,
  ): Promise<ProviderWorkDetails | null> {
    const entry = await this.findEntry.execute({ provider, externalId });
    return entry && entry.typeId === typeId ? this.toDetails(entry, provider) : null;
  }

  private toWorks(entries: readonly CatalogEntry[]): ProviderWork[] {
    return entries.flatMap((entry) => {
      const ref = entry.externalRefs.find((candidate) => candidate.url !== null);
      const work = ref ? this.toDetails(entry, ref.provider) : null;
      return work ? [toProviderWork(work)] : [];
    });
  }

  private toDetails(entry: CatalogEntry, provider: string): ProviderWorkDetails | null {
    const ref = entry.referenceFor(provider);
    // Sin página del proveedor no se puede citar: mejor preguntar al proveedor.
    if (!ref?.url) return null;
    const { summary, releaseDate, coverUrl } = commonDataSchema.parse(entry.data);
    return {
      provider,
      externalId: ref.externalId,
      title: entry.title,
      releaseYear: releaseYearOf({ releaseDate, releaseYear: entry.data['releaseYear'] }),
      coverUrl,
      sourceUrl: ref.url,
      facts: this.readFacts.execute({ typeId: entry.typeId, data: entry.data }),
      summary,
      releaseDate,
    };
  }
}
