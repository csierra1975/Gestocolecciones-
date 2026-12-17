import { Body, Controller, Get, Inject, Param, Put } from '@nestjs/common';
import {
  confirmBarcodeRequestSchema,
  type BarcodeMapping,
  type ConfirmBarcodeRequest,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { ConfirmBarcode, LookupBarcode } from '../application/barcode-use-cases.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';

/**
 * Índice propio de códigos de barras (ADR 054): consultar y confirmar. Solo con sesión; confirmar
 * solo añade códigos nuevos y tiene un límite por persona.
 */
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
  @RateLimit({ name: 'barcode-link', by: 'user', limit: 60, windowSeconds: 3600 })
  async remember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('barcode') barcode: string,
    @Body(new ZodValidationPipe(confirmBarcodeRequestSchema)) body: ConfirmBarcodeRequest,
  ): Promise<BarcodeMapping> {
    return unwrapOrThrow(await this.confirm.execute({ userId: user.userId, barcode, ...body }));
  }
}
