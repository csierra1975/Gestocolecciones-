import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { DraftWork } from '../../core/agent/agent-drafts';
import { CollectionsApi } from '../../data-access/collections/collections-api.service';
import { MetadataApi } from '../../data-access/metadata/metadata-api.service';
import { WorkMetadataApi } from '../../data-access/metadata/work-metadata-api.service';

/** Los videojuegos tienen su propio buscador (por plataforma); los demás tipos comparten otro. */
const GAMES_TYPE_ID = 'videogames';
const MAX_RESULTS = 10;

/** Catálogo público de obras para las herramientas de agentes. */
@Injectable({ providedIn: 'root' })
export class CatalogSearch {
  private readonly games = inject(MetadataApi);
  private readonly works = inject(WorkMetadataApi);
  private readonly collections = inject(CollectionsApi);

  async search(typeId: string, text: string): Promise<object[]> {
    if (typeId === GAMES_TYPE_ID) {
      const [result, platforms] = await Promise.all([
        firstValueFrom(this.games.search(text, null)),
        firstValueFrom(this.collections.listPlatforms()),
      ]);
      return result.items.slice(0, MAX_RESULTS).map((game) => ({
        provider: game.provider,
        externalId: game.externalId,
        title: game.title,
        releaseYear: game.releaseYear,
        platforms: platforms
          .filter((p) => game.platformIds.includes(p.id))
          .map((p) => ({ platformId: p.id, name: p.name })),
      }));
    }
    const result = await firstValueFrom(this.works.search({ typeId, text, filters: {} }));
    return result.items.slice(0, MAX_RESULTS).map((work) => ({
      provider: work.provider,
      externalId: work.externalId,
      title: work.title,
      releaseYear: work.releaseYear,
      subtitle: work.subtitle,
    }));
  }

  /** La ficha elegida, para enlazar con ella el ítem que se da de alta. */
  async details(typeId: string, provider: string, externalId: string): Promise<DraftWork> {
    const work: DraftWork =
      typeId === GAMES_TYPE_ID
        ? await firstValueFrom(this.games.details(provider, externalId))
        : await firstValueFrom(this.works.details(typeId, provider, externalId));
    return {
      provider: work.provider,
      externalId: work.externalId,
      title: work.title,
      sourceUrl: work.sourceUrl,
    };
  }
}
