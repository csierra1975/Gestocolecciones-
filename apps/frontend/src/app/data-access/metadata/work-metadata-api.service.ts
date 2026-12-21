import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { WorkDetails } from '../api/generated/models/work-details';
import type { WorkSearchResult } from '../api/generated/models/work-search-result';
import { MetadataService } from '../api/generated/services/metadata.service';

export type WorkCandidate = WorkSearchResult['items'][number];
export type { WorkDetails, WorkSearchResult };

export interface WorkSearch {
  readonly typeId: string;
  readonly text: string;
  /** Filtros que declara el tipo (`work.searchFilters`), por clave. */
  readonly filters: Readonly<Record<string, unknown>>;
}

/** Obras de cualquier tipo de colección, siempre a través del backend (ADR 084). */
@Injectable({ providedIn: 'root' })
export class WorkMetadataApi {
  private readonly metadata = inject(MetadataService);

  /**
   * Busca primero en el catálogo compartido y, si no hay nada, en el proveedor del tipo. Con
   * `skipCatalog` va directo al proveedor («¿no está la tuya?»).
   */
  search({ typeId, text, filters }: WorkSearch, skipCatalog = false): Observable<WorkSearchResult> {
    const filter = Object.entries(filters).map(([key, value]) => `${key}:${String(value)}`);
    return this.metadata.searchWorks({
      typeId,
      text,
      ...(filter.length > 0 ? { filter } : {}),
      ...(skipCatalog ? { skipCatalog: 'true' } : {}),
    });
  }

  details(typeId: string, provider: string, externalId: string): Observable<WorkDetails> {
    return this.metadata.getWorkDetails({ typeId, provider, externalId });
  }
}
