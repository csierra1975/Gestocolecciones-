import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { AppraisalService } from '../api/generated/services/appraisal.service';

/** Informe en PDF de una colección, sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class AppraisalApi {
  private readonly appraisal = inject(AppraisalService);

  /** El PDF se pide con la sesión (no hay enlaces públicos) y se entrega como Blob. */
  file(collectionId: string, lang: 'es' | 'en'): Observable<Blob> {
    return this.appraisal.downloadAppraisal({ collectionId, lang });
  }
}
