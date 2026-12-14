import { ValidationError, type FieldIssue } from '../../../shared-kernel/domain/domain-error.js';
import {
  DEFAULT_CURRENCY,
  parseCurrency,
  type CurrencyCode,
} from '../../../shared-kernel/domain/currency.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { CustomField } from './custom-field.js';

export const NAME_MAX = 100;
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
}

/**
 * Colección de un usuario (agregado raíz). El tipo se elige al crearla y no cambia (RF-11).
 * `version` sirve para el bloqueo optimista: cada edición la incrementa.
 */
export class Collection {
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
    return ok(
      new Collection({
        ...this.props,
        ...fields.value,
        version: this.props.version + 1,
        updatedAt: now,
      }),
    );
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

  isOwnedBy(userId: string): boolean {
    return this.props.ownerId === userId;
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
