import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { BarcodeMapping } from '../api/generated/models/barcode-mapping';
import type { ConfirmBarcodeRequest } from '../api/generated/models/confirm-barcode-request';
import { BarcodesService } from '../api/generated/services/barcodes.service';

export type { BarcodeMapping, ConfirmBarcodeRequest };

/** Índice propio de códigos de barras sobre el cliente generado (ADR 054). */
@Injectable({ providedIn: 'root' })
export class BarcodesApi {
  private readonly barcodes = inject(BarcodesService);

  find(barcode: string): Observable<BarcodeMapping> {
    return this.barcodes.findBarcode({ barcode });
  }

  confirm(barcode: string, body: ConfirmBarcodeRequest): Observable<BarcodeMapping> {
    return this.barcodes.confirmBarcode({ barcode, body });
  }
}
