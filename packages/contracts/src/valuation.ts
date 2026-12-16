import * as z from 'zod';

/** Fuentes del valor de mercado (ADR 062): lo pagado por la comunidad y el tablón. */
export const priceSourceCountsSchema = z.object({
  /** Precios de compra de varias personas (nunca menos de 5 distintas). */
  community: z.number().int(),
  /** Precios de anuncios Vendo cerrados. */
  board: z.number().int(),
});

/** Estimación más reciente: mediana de los datos, siempre en una sola moneda. */
export const marketEstimateSchema = z.object({
  valueMinor: z.number().int(),
  currency: z.string(),
  sampleSize: z.number().int(),
  sources: priceSourceCountsSchema,
  /** De la plataforma del ítem, o de la ficha en cualquier plataforma. */
  scope: z.enum(['platform', 'entry']),
  takenAt: z.iso.datetime(),
});
export type MarketEstimate = z.infer<typeof marketEstimateSchema>;

/** GET /collections/{collectionId}/items/{itemId}/market-value */
export const itemMarketValueSchema = z.object({
  /** Sin ficha del catálogo no hay con qué comparar. */
  catalogued: z.boolean(),
  currency: z.string(),
  estimate: marketEstimateSchema.nullable(),
  history: z.array(z.object({ takenAt: z.iso.datetime(), valueMinor: z.number().int() })),
});
export type ItemMarketValue = z.infer<typeof itemMarketValueSchema>;

/** GET /collections/{collectionId}/value-history: valor estimado frente a lo pagado. */
export const collectionValueHistorySchema = z.object({
  currency: z.string(),
  /** Ítems que se tienen (en propiedad o prestados). */
  heldItems: z.number().int(),
  /** De ellos, los ligados a una ficha del catálogo. */
  cataloguedItems: z.number().int(),
  points: z.array(
    z.object({
      takenAt: z.iso.datetime(),
      valueMinor: z.number().int(),
      /** Lo pagado por los mismos ítems valorados, en la moneda de la colección. */
      paidMinor: z.number().int(),
      valuedItems: z.number().int(),
    }),
  ),
});
export type CollectionValueHistory = z.infer<typeof collectionValueHistorySchema>;
