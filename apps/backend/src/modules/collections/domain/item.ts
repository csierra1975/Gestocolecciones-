import { ValidationError, type FieldIssue } from '../../../shared-kernel/domain/domain-error.js';
import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';
import { Money } from '../../../shared-kernel/domain/money.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import {
  conditionReportIssues,
  type ConditionCatalogValues,
  type ConditionReport,
} from './condition-report.js';
import type { ItemAdded } from './item-events.js';

export const ITEM_STATUSES = ['owned', 'wishlist', 'sold', 'lent', 'ordered'] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const ITEM_SOURCES = ['manual', 'igdb', 'rawg', 'tmdb'] as const;
export type ItemSource = (typeof ITEM_SOURCES)[number];

export function isItemSource(value: string): value is ItemSource {
  return (ITEM_SOURCES as readonly string[]).includes(value);
}

export const TITLE_MAX = 300;
export const ITEM_DESCRIPTION_MAX = 10_000;
export const TAGS_MAX = 20;
export const TAG_MAX = 50;
export const PURCHASE_PLACE_MAX = 200;
export const QUANTITY_MAX = 9999;

/** Datos editables de la copia. `attributes` llega ya validado contra el tipo. */
export interface ItemDetails {
  readonly title: string;
  readonly description: string | null;
  readonly status: ItemStatus;
  readonly quantity: number;
  readonly condition: ConditionReport | null;
  /** Fecha sin hora, `YYYY-MM-DD`. */
  readonly acquiredAt: string | null;
  readonly tags: readonly string[];
  readonly purchasePrice: Money | null;
  readonly purchasePlace: string | null;
  readonly attributes: Readonly<Record<string, unknown>>;
  /** Campos personalizados de la colección; llegan ya validados contra sus definiciones. */
  readonly customValues: Readonly<Record<string, unknown>>;
  /** Oculto en las vistas públicas aunque la colección sea pública o tenga enlace. */
  readonly hidden: boolean;
}

/** Entrada sin validar de una alta o edición; los opcionales toman su valor por defecto. */
export interface ItemDetailsInput {
  readonly title: string;
  readonly description?: string | null;
  readonly status?: string;
  readonly quantity?: number;
  readonly condition?: ConditionReport | null;
  readonly acquiredAt?: string | null;
  readonly tags?: readonly string[];
  readonly purchasePrice?: { readonly amountMinor: number; readonly currency: string } | null;
  readonly purchasePlace?: string | null;
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly customValues?: Readonly<Record<string, unknown>>;
  readonly hidden?: boolean;
}

/** Contexto que viene del tipo de colección y del catálogo, ya resuelto por el caso de uso. */
export interface ItemContext {
  readonly conditionCatalog: ConditionCatalogValues;
  /** Plataforma promovida a columna (o null si la clase no tiene). */
  readonly platformId: string | null;
}

export interface ItemProps extends ItemDetails {
  readonly id: string;
  readonly collectionId: string;
  readonly ownerId: string;
  readonly kind: string;
  readonly platformId: string | null;
  readonly catalogEntryId: string | null;
  readonly source: ItemSource;
  /**
   * Acuerdo abierto que reserva el ítem (ADR 074), o null. Solo lo cambian las operaciones de
   * reserva del repositorio, nunca una edición.
   */
  readonly lockedBy: string | null;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface AddItemProps {
  readonly id: string;
  readonly collectionId: string;
  readonly ownerId: string;
  readonly kind: string;
  readonly details: ItemDetailsInput;
  readonly context: ItemContext;
  readonly now: Date;
  /** Ficha del catálogo y proveedor de origen en el alta asistida; sin ella, alta manual. */
  readonly origin?: { readonly catalogEntryId: string; readonly source: ItemSource };
}

/**
 * Copia de un usuario dentro de una colección (agregado raíz, ADR 005). Los campos base son
 * columnas; los específicos de su clase viven en `attributes`. Precio pagado y lugar de compra
 * son campos estándar de la copia.
 */
export class Item {
  private readonly events: DomainEvent[] = [];

  private constructor(private readonly props: ItemProps) {}

  static add(input: AddItemProps): Result<Item, ValidationError> {
    const details = validateDetails(input.details, input.context.conditionCatalog);
    if (!details.ok) return details;
    const item = new Item({
      id: input.id,
      collectionId: input.collectionId,
      ownerId: input.ownerId,
      kind: input.kind,
      ...details.value,
      platformId: input.context.platformId,
      catalogEntryId: input.origin?.catalogEntryId ?? null,
      source: input.origin?.source ?? 'manual',
      lockedBy: null,
      version: 1,
      createdAt: input.now,
      updatedAt: input.now,
    });
    const added: ItemAdded = {
      type: 'ItemAdded',
      occurredAt: input.now,
      itemId: item.id,
      collectionId: item.collectionId,
      ownerId: item.ownerId,
      kind: item.kind,
      platformId: item.platformId,
      catalogEntryId: item.catalogEntryId,
      hidden: item.hidden,
    };
    item.events.push(added);
    return ok(item);
  }

  static restore(props: ItemProps): Item {
    return new Item({ ...props });
  }

  /** Devuelve el ítem con los datos sustituidos y la versión siguiente. */
  edit(details: ItemDetailsInput, context: ItemContext, now: Date): Result<Item, ValidationError> {
    const validated = validateDetails(details, context.conditionCatalog);
    if (!validated.ok) return validated;
    return ok(
      new Item({
        ...this.props,
        ...validated.value,
        platformId: context.platformId,
        version: this.props.version + 1,
        updatedAt: now,
      }),
    );
  }

  /** Devuelve el ítem marcado como entregado en un intercambio (ya no es de su dueño). */
  markTraded(now: Date): Item {
    return new Item({
      ...this.props,
      status: 'sold',
      version: this.props.version + 1,
      updatedAt: now,
    });
  }

  /**
   * Deshace `markTraded`: el intercambio no llegó a completarse (p. ej. se canceló a la vez) y
   * el ítem vuelve a estar en propiedad.
   */
  returnFromTrade(now: Date): Item {
    return new Item({
      ...this.props,
      status: 'owned',
      version: this.props.version + 1,
      updatedAt: now,
    });
  }

  /** Eventos pendientes de publicar; se vacían al leerlos. */
  pullEvents(): DomainEvent[] {
    return this.events.splice(0);
  }

  /** Datos editables actuales, como base de una edición parcial. */
  details(): ItemDetails {
    const { title, description, status, quantity, condition, acquiredAt, tags } = this.props;
    const { purchasePrice, purchasePlace, attributes, customValues, hidden } = this.props;
    return {
      title,
      description,
      status,
      quantity,
      condition,
      acquiredAt,
      tags,
      purchasePrice,
      purchasePlace,
      attributes,
      customValues,
      hidden,
    };
  }

  get id(): string {
    return this.props.id;
  }
  get collectionId(): string {
    return this.props.collectionId;
  }
  get ownerId(): string {
    return this.props.ownerId;
  }
  get kind(): string {
    return this.props.kind;
  }
  get platformId(): string | null {
    return this.props.platformId;
  }
  get catalogEntryId(): string | null {
    return this.props.catalogEntryId;
  }
  get version(): number {
    return this.props.version;
  }
  get hidden(): boolean {
    return this.props.hidden;
  }
  /** Reservado por un acuerdo abierto: ni se borra, ni cambia de estado, ni se compromete en otro sitio. */
  get locked(): boolean {
    return this.props.lockedBy !== null;
  }

  toProps(): ItemProps {
    return { ...this.props };
  }
}

const isStatus = (value: string): value is ItemStatus =>
  (ITEM_STATUSES as readonly string[]).includes(value);

function validateDetails(
  input: ItemDetailsInput,
  catalog: ConditionCatalogValues,
): Result<ItemDetails, ValidationError> {
  const issues: FieldIssue[] = [];
  const title = input.title.trim();
  if (!title) issues.push({ path: 'title', code: 'required' });
  else if (title.length > TITLE_MAX) issues.push({ path: 'title', code: 'too_long' });

  const description = input.description?.trim() || null;
  if (description && description.length > ITEM_DESCRIPTION_MAX) {
    issues.push({ path: 'description', code: 'too_long' });
  }

  const status = input.status ?? 'owned';
  if (!isStatus(status)) issues.push({ path: 'status', code: 'invalid_value' });

  const quantity = input.quantity ?? 1;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > QUANTITY_MAX) {
    issues.push({ path: 'quantity', code: 'invalid_value' });
  }

  const condition = input.condition ?? null;
  if (condition) issues.push(...conditionReportIssues(condition, catalog));

  const acquiredAt = input.acquiredAt ?? null;
  if (acquiredAt !== null && !isCalendarDate(acquiredAt)) {
    issues.push({ path: 'acquiredAt', code: 'invalid_date' });
  }

  const tags = normalizeTags(input.tags ?? []);
  if (tags.length > TAGS_MAX) issues.push({ path: 'tags', code: 'too_many' });
  if (tags.some((tag) => tag.length > TAG_MAX)) issues.push({ path: 'tags', code: 'too_long' });

  let purchasePrice: Money | null = null;
  if (input.purchasePrice) {
    const money = Money.of(input.purchasePrice.amountMinor, input.purchasePrice.currency);
    if (money.ok) purchasePrice = money.value;
    else {
      issues.push(...money.error.issues.map((i) => ({ ...i, path: `purchasePrice.${i.path}` })));
    }
  }

  const purchasePlace = input.purchasePlace?.trim() || null;
  if (purchasePlace && purchasePlace.length > PURCHASE_PLACE_MAX) {
    issues.push({ path: 'purchasePlace', code: 'too_long' });
  }

  if (issues.length > 0 || !isStatus(status)) return err(new ValidationError(issues));
  return ok({
    title,
    description,
    status,
    quantity,
    condition,
    acquiredAt,
    tags,
    purchasePrice,
    purchasePlace,
    attributes: input.attributes,
    customValues: input.customValues ?? {},
    hidden: input.hidden ?? false,
  });
}

/** Etiquetas recortadas, sin vacías ni repetidas (sin distinguir mayúsculas). */
function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim();
    const key = tag.toLowerCase();
    if (tag && !seen.has(key)) {
      seen.add(key);
      result.push(tag);
    }
  }
  return result;
}

function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y ?? 0, (m ?? 0) - 1, d ?? 0));
  return (
    date.getUTCFullYear() === y && date.getUTCMonth() === (m ?? 0) - 1 && date.getUTCDate() === d
  );
}
