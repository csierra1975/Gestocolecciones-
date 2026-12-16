import * as z from 'zod';

export const BARCODE_TITLE_MAX_LENGTH = 200;

/** Un código de barras ya identificado: a qué ficha de un proveedor de metadatos corresponde. */
export const barcodeMappingSchema = z.object({
  barcode: z.string(),
  provider: z.string(),
  externalId: z.string(),
  title: z.string(),
  platformId: z.uuid().nullable(),
});
export type BarcodeMapping = z.infer<typeof barcodeMappingSchema>;

/**
 * PUT /barcodes/{barcode}: la persona confirma que ese código es esa ficha (el alta asistida
 * la acaba de elegir). La última confirmación manda.
 */
export const confirmBarcodeRequestSchema = z.strictObject({
  provider: z.string().max(40),
  externalId: z.string().max(40),
  title: z.string().max(BARCODE_TITLE_MAX_LENGTH * 2),
  platformId: z.uuid().optional(),
});
export type ConfirmBarcodeRequest = z.infer<typeof confirmBarcodeRequestSchema>;
