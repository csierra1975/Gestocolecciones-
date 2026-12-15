import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { ExportJob } from '../api/generated/models/export-job';
import { ExportsService } from '../api/generated/services/exports.service';

export type { ExportJob };
export type ExportFormat = ExportJob['format'];

/** Exportaciones de una colección sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class ExportsApi {
  private readonly exports = inject(ExportsService);

  start(collectionId: string, format: ExportFormat): Observable<ExportJob> {
    return this.exports.startExport({ collectionId, body: { format } });
  }

  get(collectionId: string, exportId: string): Observable<ExportJob> {
    return this.exports.getExport({ collectionId, exportId });
  }

  /** El fichero se pide con la sesión (no hay enlaces públicos) y se entrega como Blob. */
  file(collectionId: string, exportId: string): Observable<Blob> {
    return this.exports.downloadExport({ collectionId, exportId });
  }
}
