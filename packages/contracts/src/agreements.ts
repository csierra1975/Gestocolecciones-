import * as z from 'zod';
import { moneySchema } from './items.js';
import { profileSummarySchema } from './profiles.js';

/** Compraventa (ítems a cambio de dinero) o intercambio (ítems por ítems, con o sin compensación). */
export const AGREEMENT_KINDS = ['sale', 'exchange'] as const;
export const agreementKindSchema = z.enum(AGREEMENT_KINDS);
export type AgreementKind = z.infer<typeof agreementKindSchema>;

export const AGREEMENT_STATUSES = [
  'proposed',
  'accepted',
  'rejected',
  'cancelled',
  'fulfilled',
] as const;
export const agreementStatusSchema = z.enum(AGREEMENT_STATUSES);
export type AgreementStatus = z.infer<typeof agreementStatusSchema>;

/** Entrega en mano o por envío. */
export const DELIVERY_METHODS = ['in_person', 'shipping'] as const;
export const deliveryMethodSchema = z.enum(DELIVERY_METHODS);
export type DeliveryMethod = z.infer<typeof deliveryMethodSchema>;

/** Cada una de las dos partes de un acuerdo. */
export const agreementPartySchema = z.enum(['proposer', 'counterparty']);
export type AgreementParty = z.infer<typeof agreementPartySchema>;

export const AGREEMENT_ITEMS_MAX = 10;
export const AGREEMENT_SHIPPING_DETAILS_MAX_LENGTH = 500;
export const AGREEMENT_TERMS_MAX_LENGTH = 1000;

/**
 * POST /me/agreements: deja constancia de un acuerdo con otra persona (ADR 074). Quien propone
 * pone sus ítems (`givenItemIds`) y, si es el caso, los ítems públicos que recibe de la otra
 * parte (`receivedItemIds`). El precio y los gastos de envío dicen quién los paga. No tiene valor
 * legal ni mueve dinero: es un registro que las dos partes aceptan.
 */
export const proposeAgreementRequestSchema = z.strictObject({
  kind: agreementKindSchema,
  counterpartyHandle: z.string().min(1).max(60),
  givenItemIds: z.array(z.uuid()).max(AGREEMENT_ITEMS_MAX),
  receivedItemIds: z.array(z.uuid()).max(AGREEMENT_ITEMS_MAX).default([]),
  price: moneySchema.optional(),
  pricePaidBy: agreementPartySchema.optional(),
  delivery: deliveryMethodSchema,
  shippingCost: moneySchema.optional(),
  shippingPaidBy: agreementPartySchema.optional(),
  shippingDetails: z
    .string()
    .max(AGREEMENT_SHIPPING_DETAILS_MAX_LENGTH * 2)
    .optional(),
  terms: z
    .string()
    .max(AGREEMENT_TERMS_MAX_LENGTH * 2)
    .optional(),
});
export type ProposeAgreementRequest = z.input<typeof proposeAgreementRequestSchema>;

/** Cuerpo de las transiciones. `expectedVersion` es la versión que la persona ha visto. */
export const agreementTransitionRequestSchema = z.strictObject({
  expectedVersion: z.number().int().min(1).optional(),
});
export type AgreementTransitionRequest = z.infer<typeof agreementTransitionRequestSchema>;

const agreementItemSchema = z.object({
  itemId: z.uuid(),
  /** Título cuando se registró el acuerdo. */
  title: z.string(),
});

export const AGREEMENT_ACTIONS = ['accept', 'reject', 'cancel', 'confirm'] as const;

export const agreementSchema = z.object({
  id: z.uuid(),
  kind: agreementKindSchema,
  status: agreementStatusSchema,
  /** Papel de quien consulta. */
  role: agreementPartySchema,
  proposer: profileSummarySchema,
  counterparty: profileSummarySchema,
  /** Lo que entrega quien propone. */
  proposerItems: z.array(agreementItemSchema),
  /** Lo que entrega la otra parte. */
  counterpartyItems: z.array(agreementItemSchema),
  price: moneySchema.nullable(),
  pricePaidBy: agreementPartySchema.nullable(),
  delivery: deliveryMethodSchema,
  shippingCost: moneySchema.nullable(),
  shippingPaidBy: agreementPartySchema.nullable(),
  /** Solo lo ven las dos partes. */
  shippingDetails: z.string().nullable(),
  terms: z.string().nullable(),
  confirmedByMe: z.boolean(),
  confirmedByThem: z.boolean(),
  /** Para el bloqueo optimista: se devuelve en `expectedVersion`. */
  version: z.number().int(),
  /** Qué puede hacer quien consulta ahora mismo. */
  actions: z.array(z.enum(AGREEMENT_ACTIONS)),
  createdAt: z.iso.datetime(),
  /** Cuándo lo aceptó la otra parte: desde entonces los términos son los dos. */
  acceptedAt: z.iso.datetime().nullable(),
  /** Cuándo confirmaron las dos partes que se cumplió. */
  fulfilledAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
});
export type Agreement = z.infer<typeof agreementSchema>;

export const listAgreementsQuerySchema = z.strictObject({
  status: agreementStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(500).optional(),
});
export type ListAgreementsQuery = z.input<typeof listAgreementsQuerySchema>;

export const agreementPageSchema = z.object({
  items: z.array(agreementSchema),
  nextCursor: z.string().nullable(),
});
export type AgreementPage = z.infer<typeof agreementPageSchema>;
