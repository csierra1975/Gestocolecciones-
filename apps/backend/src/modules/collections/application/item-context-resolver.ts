import { ValidationError, type NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { FieldValues, ValidateItemAttributes } from '../../type-system/index.js';
import type { Collection } from '../domain/collection.js';
import type { ItemContext } from '../domain/item.js';

/** Búsqueda de plataformas del catálogo (la implementa FindPlatform del módulo catalog). */
export interface PlatformLookup {
  execute(query: { platformId: string }): Promise<Result<{ id: string }, NotFoundError>>;
}

export interface ResolvedItemContext {
  readonly attributes: FieldValues;
  readonly context: ItemContext;
}

/**
 * Valida los campos específicos contra el tipo de la colección y resuelve lo que el ítem
 * necesita de otros módulos: la plataforma promovida (que debe existir en el catálogo) y el
 * catálogo del estado de conservación de su clase.
 */
export class ItemContextResolver {
  constructor(
    private readonly validateAttributes: ValidateItemAttributes,
    private readonly findPlatform: PlatformLookup,
  ) {}

  async resolve(
    collection: Collection,
    kind: string,
    attributes: unknown,
  ): Promise<Result<ResolvedItemContext, ValidationError>> {
    const validated = this.validateAttributes.execute({
      typeId: collection.typeId,
      kind,
      attributes,
    });
    if (!validated.ok) return validated;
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
