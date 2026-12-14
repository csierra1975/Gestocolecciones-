import { ValidationError, type NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type {
  FieldDefinition,
  FieldValues,
  ValidateFieldValues,
  ValidateItemAttributes,
} from '../../type-system/index.js';
import type { Collection } from '../domain/collection.js';
import type { CustomField } from '../domain/custom-field.js';
import type { ItemContext } from '../domain/item.js';

/** Búsqueda de plataformas del catálogo (la implementa FindPlatform del módulo catalog). */
export interface PlatformLookup {
  execute(query: { platformId: string }): Promise<Result<{ id: string }, NotFoundError>>;
}

export interface ResolvedItemContext {
  readonly attributes: FieldValues;
  readonly customValues: FieldValues;
  readonly context: ItemContext;
}

/**
 * Valida los campos específicos contra el tipo de la colección y los personalizados contra
 * las definiciones de la colección (mismo motor, ADR 014), y resuelve lo que el ítem
 * necesita de otros módulos: la plataforma promovida (que debe existir en el catálogo) y el
 * catálogo del estado de conservación de su clase.
 */
export class ItemContextResolver {
  constructor(
    private readonly validateAttributes: ValidateItemAttributes,
    private readonly validateCustomValues: ValidateFieldValues,
    private readonly findPlatform: PlatformLookup,
  ) {}

  async resolve(
    collection: Collection,
    kind: string,
    attributes: unknown,
    customValues: unknown = {},
  ): Promise<Result<ResolvedItemContext, ValidationError>> {
    const validated = this.validateAttributes.execute({
      typeId: collection.typeId,
      kind,
      attributes,
    });
    const custom = this.validateCustomValues.execute({
      fields: collection.customFields.map(toFieldDefinition),
      values: customValues,
      path: 'customValues',
    });
    if (!validated.ok || !custom.ok) {
      return err(
        new ValidationError([
          ...(validated.ok ? [] : validated.error.issues),
          ...(custom.ok ? [] : custom.error.issues),
        ]),
      );
    }
    const platformField = validated.value.kind.fields.find(
      (field) => field.dataType === 'platform' && field.promoted,
    );
    const platformValue = platformField ? validated.value.attributes[platformField.key] : undefined;
    let platformId: string | null = null;
    if (platformField && typeof platformValue === 'string') {
      const platform = await this.findPlatform.execute({ platformId: platformValue });
      if (!platform.ok) {
        return err(
          new ValidationError([
            { path: `attributes.${platformField.key}`, code: 'unknown_platform' },
          ]),
        );
      }
      platformId = platform.value.id;
    }
    const { components, defects } = validated.value.kind.condition;
    return ok({
      attributes: validated.value.attributes,
      customValues: custom.value,
      context: {
        platformId,
        conditionCatalog: {
          components: components.map((c) => c.value),
          defects: defects.map((d) => d.value),
        },
      },
    });
  }
}

/** El motor de validación trabaja con definiciones; la etiqueta de la persona no le afecta. */
function toFieldDefinition(field: CustomField): FieldDefinition {
  return {
    key: field.key,
    labelKey: field.label,
    dataType: field.dataType,
    required: field.required,
    ...(field.options
      ? {
          options: field.options.map((option) => ({ value: option.value, labelKey: option.label })),
        }
      : {}),
    ...(field.constraints ? { constraints: field.constraints } : {}),
  };
}
