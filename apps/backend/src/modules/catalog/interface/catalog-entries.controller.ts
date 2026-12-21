import { Controller, Get, Header, Inject, Param } from '@nestjs/common';
import type { CatalogEntry as CatalogEntryDto } from '@gestocolecciones/contracts';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ReadWorkFacts } from '../../type-system/index.js';
import { GetCatalogEntry } from '../application/get-catalog-entry.use-case.js';
import type { CatalogEntry } from '../domain/catalog-entry.js';
import { httpsUrl, isoDate } from '../domain/work-summary.js';

export const entryIdPipe = new UuidParamPipe('catalog_entry_not_found');

/** Fichas compartidas de obras, con la atribución a su proveedor (ADR 028). Requiere sesión. */
@Controller('catalog/entries')
export class CatalogEntriesController {
  constructor(
    @Inject(GetCatalogEntry) private readonly getEntry: GetCatalogEntry,
    @Inject(ReadWorkFacts) private readonly readFacts: ReadWorkFacts,
  ) {}

  @Get(':entryId')
  @Header('Cache-Control', 'private, max-age=3600')
  async get(@Param('entryId', entryIdPipe) entryId: string): Promise<CatalogEntryDto> {
    const entry = unwrapOrThrow(await this.getEntry.execute({ entryId }));
    return toCatalogEntryDto(entry, this.readFacts.execute(entry));
  }
}

/**
 * Los datos de la ficha vienen de proveedores externos y se guardan como JSON: solo se
 * exponen los campos conocidos y con el tipo esperado.
 */
export function toCatalogEntryDto(
  entry: CatalogEntry,
  facts: Readonly<Record<string, unknown>>,
): CatalogEntryDto {
  const data = entry.data;
  return {
    id: entry.id,
    kind: entry.kind,
    title: entry.title,
    coverUrl: httpsUrl(data['coverUrl']),
    summary: typeof data['summary'] === 'string' ? data['summary'] : null,
    releaseDate: isoDate(data['releaseDate']),
    genres: strings(data['genres']),
    developers: strings(data['developers']),
    publishers: strings(data['publishers']),
    originalTitle: typeof data['originalTitle'] === 'string' ? data['originalTitle'] : null,
    runtimeMinutes: positiveInt(data['runtimeMinutes']),
    directors: strings(data['directors']),
    cast: strings(data['cast']),
    facts: { ...facts },
    sources: entry.externalRefs.map((ref) => ({ provider: ref.provider, url: httpsUrl(ref.url) })),
    fetchedAt: entry.fetchedAt?.toISOString() ?? null,
  };
}

function positiveInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}
