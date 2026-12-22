import { Controller, Get, Header, Inject, Param, Query } from '@nestjs/common';
import {
  searchWorksQuerySchema,
  type WorkDetails as WorkDetailsDto,
  type WorkSearchResult as WorkSearchResultDto,
} from '@gestocolecciones/contracts';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { GetWorkDetails } from '../application/get-work-details.use-case.js';
import { SearchWorks } from '../application/search-works.use-case.js';
import type { WorkCandidate } from '../domain/work-metadata.js';
import { pathSegmentPipe } from './path-segment.pipe.js';

const searchQueryPipe = new ZodValidationPipe(searchWorksQuerySchema);

/**
 * Metadatos de las obras de cualquier tipo de colección para el alta asistida (ADR 084).
 * Requiere sesión. Las búsquedas tienen un límite propio porque consumen cuota del proveedor.
 */
@Controller('metadata/types/:typeId')
export class WorkMetadataController {
  constructor(
    @Inject(SearchWorks) private readonly searchWorks: SearchWorks,
    @Inject(GetWorkDetails) private readonly getWorkDetails: GetWorkDetails,
  ) {}

  @Get('search')
  @RateLimit({ name: 'metadata-search', limit: 30, windowSeconds: 60 })
  @Header('Cache-Control', 'private, max-age=300')
  async search(
    @Param('typeId', pathSegmentPipe) typeId: string,
    @Query() rawQuery: Record<string, unknown>,
  ): Promise<WorkSearchResultDto> {
    const query = searchQueryPipe.transform(rawQuery);
    const result = unwrapOrThrow(
      await this.searchWorks.execute({
        typeId,
        text: query.text,
        filters: filtersOf(query.filter),
        limit: query.limit,
        skipCatalog: query.skipCatalog,
      }),
    );
    return {
      provider: result.provider,
      source: result.source,
      items: result.items.map(candidateDto),
    };
  }

  @Get('works/:provider/:externalId')
  @RateLimit({ name: 'metadata-details', limit: 60, windowSeconds: 60 })
  @Header('Cache-Control', 'private, max-age=3600')
  async details(
    @Param('typeId', pathSegmentPipe) typeId: string,
    @Param('provider', pathSegmentPipe) provider: string,
    @Param('externalId', pathSegmentPipe) externalId: string,
  ): Promise<WorkDetailsDto> {
    const work = unwrapOrThrow(await this.getWorkDetails.execute({ typeId, provider, externalId }));
    return { ...candidateDto(work), summary: work.summary, releaseDate: work.releaseDate };
  }
}

/** `clave:valor` (uno o varios) como objeto. El esquema ya garantiza el formato. */
function filtersOf(filter: string | string[] | undefined): Record<string, string> {
  return Object.fromEntries(
    [filter ?? []].flat().map((pair) => {
      const separator = pair.indexOf(':');
      return [pair.slice(0, separator), pair.slice(separator + 1)];
    }),
  );
}

function candidateDto(work: WorkCandidate): WorkSearchResultDto['items'][number] {
  const { provider, externalId, title, subtitle, releaseYear, coverUrl, sourceUrl, facts } = work;
  return {
    provider,
    externalId,
    title,
    subtitle,
    releaseYear,
    coverUrl,
    sourceUrl,
    facts: { ...facts },
  };
}
