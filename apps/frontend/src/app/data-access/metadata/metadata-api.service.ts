import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { CoverIdentification } from '../api/generated/models/cover-identification';
import type { GameDetails } from '../api/generated/models/game-details';
import type { GameSearchResult } from '../api/generated/models/game-search-result';
import { MetadataService } from '../api/generated/services/metadata.service';

export type GameCandidate = GameSearchResult['items'][number];
export type { CoverIdentification, GameDetails, GameSearchResult };

/** Metadatos de juegos de proveedores externos, siempre a través del backend (ADR 028). */
@Injectable({ providedIn: 'root' })
export class MetadataApi {
  private readonly metadata = inject(MetadataService);

  search(text: string, platformId: string | null): Observable<GameSearchResult> {
    return this.metadata.searchGames({ text, ...(platformId ? { platform: platformId } : {}) });
  }

  details(provider: string, externalId: string): Observable<GameDetails> {
    return this.metadata.getGameDetails({ provider, externalId });
  }

  /** Identifica un juego por la foto de su portada (OCR en el servidor, ADR 065). */
  identifyCover(photo: Blob): Observable<CoverIdentification> {
    return this.metadata.identifyGameFromCover({ body: photo });
  }
}
