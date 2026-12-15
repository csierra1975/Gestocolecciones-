import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { ImportJob } from '../api/generated/models/import-job';
import type { ImportRow } from '../api/generated/models/import-row';
import { ImportsService } from '../api/generated/services/imports.service';

export type { ImportJob, ImportRow };
export type ImportSelection = NonNullable<ImportRow['selection']>;
export type ImportCandidate = ImportRow['candidates'][number];

/** Importaciones de CSV de una colección sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class ImportsApi {
  private readonly imports = inject(ImportsService);

  /**
   * Sube el fichero tal cual. Se reenvía como `text/csv` aunque el sistema le dé otro tipo
   * (Windows suele llamar a los CSV `application/vnd.ms-excel`).
   */
  start(collectionId: string, file: File): Observable<ImportJob> {
    return this.imports.startImport({
      collectionId,
      fileName: file.name,
      body: new Blob([file], { type: 'text/csv' }),
    });
  }

  get(collectionId: string, importId: string): Observable<ImportJob> {
    return this.imports.getImport({ collectionId, importId });
  }

  select(
    collectionId: string,
    importId: string,
    line: number,
    selection: ImportSelection,
  ): Observable<ImportRow> {
    return this.imports.selectImportRow({
      collectionId,
      importId,
      line: String(line),
      body: { selection },
    });
  }

  confirm(
    collectionId: string,
    importId: string,
    unresolved: 'manual' | 'skip',
  ): Observable<ImportJob> {
    return this.imports.confirmImport({ collectionId, importId, body: { unresolved } });
  }

  undo(collectionId: string, importId: string): Observable<ImportJob> {
    return this.imports.undoImport({ collectionId, importId });
  }

  template(collectionId: string): Observable<Blob> {
    return this.imports.getImportTemplate({ collectionId });
  }
}
