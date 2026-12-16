import { Body, Controller, Get, Inject, Param, Put } from '@nestjs/common';
import {
  confirmBarcodeRequestSchema,
  type BarcodeMapping,
  type ConfirmBarcodeRequest,
} from '@gestocolecciones/contracts';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { ConfirmBarcode, LookupBarcode } from '../application/barcode-use-cases.js';

/** Índice propio de códigos de barras (ADR 054): consultar y confirmar. Solo con sesión. */
@Controller('barcodes')
export class BarcodesController {
  constructor(
    @Inject(LookupBarcode) private readonly lookup: LookupBarcode,
    @Inject(ConfirmBarcode) private readonly confirm: ConfirmBarcode,
  ) {}

  @Get(':barcode')
  async find(@Param('barcode') barcode: string): Promise<BarcodeMapping> {
    return unwrapOrThrow(await this.lookup.execute({ barcode }));
  }

  @Put(':barcode')
  async remember(
    @Param('barcode') barcode: string,
    @Body(new ZodValidationPipe(confirmBarcodeRequestSchema)) body: ConfirmBarcodeRequest,
  ): Promise<BarcodeMapping> {
    return unwrapOrThrow(await this.confirm.execute({ barcode, ...body }));
  }
}
