import {
  ConflictError,
  ValidationError,
  type FieldIssue,
} from '../../../shared-kernel/domain/domain-error.js';
import {
  DEFAULT_CURRENCY,
  parseCurrency,
  type CurrencyCode,
} from '../../../shared-kernel/domain/currency.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';
import type { CustomField } from './custom-field.js';
import type { CollectionPublished } from './item-events.js';

export const NAME_MAX = 100;

/**
 * Quién ve la colección: solo su dueña (por defecto), quien tenga el enlace o cualquiera
 * (y entonces aparece en el perfil y en el portal).
 */
export const COLLECTION_VISIBILITIES = ['private', 'unlisted', 'public'] as const;
export type CollectionVisibility = (typeof COLLECTION_VISIBILITIES)[number];

const isVisibility = (value: string): value is CollectionVisibility =>
  (COLLECTION_VISIBILITIES as readonly string[]).includes(value);
export const DESCRIPTION_MAX = 2000;

export interface CollectionProps {
  readonly id: string;
  readonly ownerId: string;
  readonly typeId: string;
  readonly typeVersion: number;
  readonly name: string;
  readonly description: string | null;
  readonly currency: CurrencyCode;
  /** Campos personalizados de la colección, en el orden en que se muestran. */
  readonly customFields: readonly CustomField[];
  readonly visibility: CollectionVisibility;
  /** Identificador del enlace secreto (ADR 081): empieza siendo `id` y se puede cambiar. */
  readonly shareId: string;
  /** Cuándo pasó a pública por primera vez (para el portal); null si nunca lo ha sido. */
  readonly publishedAt: Date | null;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateCollectionProps {
  readonly id: string;
  readonly ownerId: string;
  readonly typeId: string;
  readonly typeVersion: number;
  readonly name: string;
  readonly description?: string | null;
  readonly currency?: string;
  readonly now: Date;
}

/** Cambios de una edición. `description: null` la borra; una clave ausente no cambia. */
export interface CollectionChanges {
  readonly name?: string;
  readonly description?: string | null;
  readonly currency?: string;
  readonly visibility?: string;
}

/**
 * Colección de un usuario (agregado raíz). El tipo se elige al crearla y no cambia (RF-11).
 * `version` sirve para el bloqueo optimista: cada edición la incrementa.
 */
export class Collection {
  private readonly events: DomainEvent[] = [];

  private constructor(private readonly props: CollectionProps) {}

  static create(input: CreateCollectionProps): Result<Collection, ValidationError> {
    const fields = validate({
      name: input.name,
      description: input.description ?? null,
      currency: input.currency ?? DEFAULT_CURRENCY,
    });
    if (!fields.ok) return fields;
    return ok(
      new Collection({
        id: input.id,
        ownerId: input.ownerId,
        typeId: input.typeId,
        typeVersion: input.typeVersion,
        ...fields.value,
        customFields: [],
        visibility: 'private',
        shareId: input.id,
        publishedAt: null,
        version: 1,
        createdAt: input.now,
        updatedAt: input.now,
      }),
    );
  }

  static restore(props: CollectionProps): Collection {
    return new Collection({ ...props });
  }

  /** Devuelve la colección editada con la versión siguiente. */
  edit(changes: CollectionChanges, now: Date): Result<Collection, ValidationError> {
    const fields = validate({
      name: changes.name ?? this.props.name,
      description: changes.description === undefined ? this.props.description : changes.description,
      currency: changes.currency ?? this.props.currency,
    });
    if (!fields.ok) return fields;
    const visibility = changes.visibility ?? this.props.visibility;
    if (!isVisibility(visibility)) {
      return err(new ValidationError([{ path: 'visibility', code: 'invalid_value' }]));
    }
    const publishedAt = this.props.publishedAt ?? (visibility === 'public' ? now : null);
    const edited = new Collection({
      ...this.props,
      ...fields.value,
      visibility,
      publishedAt,
      version: this.props.version + 1,
      updatedAt: now,
    });
    // Solo la primera publicación se anuncia: ir y volver de privada no llena el portal.
    if (this.props.publishedAt === null && publishedAt !== null) {
      const published: CollectionPublished = {
        type: 'CollectionPublished',
        occurredAt: now,
        collectionId: this.props.id,
        ownerId: this.props.ownerId,
      };
      edited.events.push(published);
    }
    return ok(edited);
  }

  /** Eventos pendientes de publicar; se vacían al leerlos. */
  pullEvents(): DomainEvent[] {
    return this.events.splice(0);
  }

  /** Sustituye los campos personalizados (ya validados con `defineCustomFields`). */
  withCustomFields(customFields: readonly CustomField[], now: Date): Collection {
    return new Collection({
      ...this.props,
      customFields: [...customFields],
      version: this.props.version + 1,
      updatedAt: now,
    });
  }

  /**
   * Cambia el enlace secreto; el anterior deja de funcionar. En una colección pública no
   * serviría de nada, porque cualquiera la encuentra por su id: se rechaza.
   */
  renewShareLink(shareId: string, now: Date): Result<Collection, ConflictError> {
    if (this.isPublic()) return err(new ConflictError('collection_is_public'));
    return ok(
      new Collection({
        ...this.props,
        shareId,
        version: this.props.version + 1,
        updatedAt: now,
      }),
    );
  }

  isOwnedBy(userId: string): boolean {
    return this.props.ownerId === userId;
  }

  /**
   * Si `ref` (lo que lleva el enlace) da acceso sin ser su dueña: el enlace secreto vigente, si
   * no es privada, y también el id cuando es pública.
   */
  isSharedAs(ref: string): boolean {
    if (this.props.visibility === 'private') return false;
    return ref === this.props.shareId || (this.isPublic() && ref === this.props.id);
  }

  private isPublic(): boolean {
    return this.props.visibility === 'public';
  }

  /** Identificador que ven los demás: el id solo sale si la colección es pública. */
  get publicRef(): string {
    return this.isPublic() ? this.props.id : this.props.shareId;
  }

  get id(): string {
    return this.props.id;
  }
  get ownerId(): string {
    return this.props.ownerId;
  }
  get typeId(): string {
    return this.props.typeId;
  }
  get typeVersion(): number {
    return this.props.typeVersion;
  }
  get name(): string {
    return this.props.name;
  }
  get description(): string | null {
    return this.props.description;
  }
  get currency(): CurrencyCode {
    return this.props.currency;
  }
  get customFields(): readonly CustomField[] {
    return this.props.customFields;
  }
  get visibility(): CollectionVisibility {
    return this.props.visibility;
  }
  get shareId(): string {
    return this.props.shareId;
  }
  get publishedAt(): Date | null {
    return this.props.publishedAt;
  }
  get version(): number {
    return this.props.version;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  toProps(): CollectionProps {
    return { ...this.props };
  }
}

function validate(input: {
  name: string;
  description: string | null;
  currency: string;
}): Result<{ name: string; description: string | null; currency: CurrencyCode }, ValidationError> {
  const issues: FieldIssue[] = [];
  const name = input.name.trim();
  if (name.length === 0) issues.push({ path: 'name', code: 'required' });
  else if (name.length > NAME_MAX) issues.push({ path: 'name', code: 'too_long' });
  const description = input.description?.trim() || null;
  if (description && description.length > DESCRIPTION_MAX) {
    issues.push({ path: 'description', code: 'too_long' });
  }
  const currency = parseCurrency(input.currency);
  if (!currency) issues.push({ path: 'currency', code: 'invalid_currency' });
  if (issues.length > 0 || !currency) return err(new ValidationError(issues));
  return ok({ name, description, currency });
}
