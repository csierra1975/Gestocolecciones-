import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { CoverIdentification } from '../api/generated/models/cover-identification';
import type { GameDetails } from '../api/generated/models/game-details';
import type { GameSearchResult } from '../api/generated/models/game-search-result';
import { MetadataService } from '../api/generated/services/metadata.service';

export type GameCandidate = GameSearchResult['items'][number];
export type { CoverIdentification, GameDetails, GameSearchResult };

/** Metadatos de juegos (catálogo compartido y proveedores externos), siempre a través del backend (ADR 028). */
@Injectable({ providedIn: 'root' })
export class MetadataApi {
  private readonly metadata = inject(MetadataService);

  /**
   * Busca primero en nuestro catálogo compartido y, si ahí no hay nada, en IGDB/RAWG (ADR 069).
   * `skipCatalog` va directamente al proveedor. `tags` deja solo los juegos que tienen todas
   * esas etiquetas (géneros, temas, modos... del proveedor).
   */
  search(
    text: string,
    platformId: string | null,
    skipCatalog = false,
    tags: readonly string[] = [],
  ): Observable<GameSearchResult> {
    return this.metadata.searchGames({
      text,
      ...(platformId ? { platform: platformId } : {}),
      ...(skipCatalog ? { skipCatalog: 'true' } : {}),
      ...(tags.length > 0 ? { tags: tags.join(',') } : {}),
    });
  }

  details(provider: string, externalId: string): Observable<GameDetails> {
    return this.metadata.getGameDetails({ provider, externalId });
  }

  /** Identifica un juego por la foto de su portada (OCR en el servidor, ADR 065). */
  identifyCover(photo: Blob): Observable<CoverIdentification> {
    return this.metadata.identifyGameFromCover({ body: photo });
  }
}
