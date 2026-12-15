import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { CatalogEntry } from '../api/generated/models/catalog-entry';
import { CatalogService } from '../api/generated/services/catalog.service';

export type { CatalogEntry };

/** Fichas compartidas del catálogo, con la atribución a su proveedor (ADR 028). */
@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly catalog = inject(CatalogService);

  getEntry(entryId: string): Observable<CatalogEntry> {
    return this.catalog.getCatalogEntry({ entryId });
  }
}
