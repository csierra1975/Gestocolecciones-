import type { TypeRegistry } from '../domain/type-registry.js';
import type { AttributesValidator, FieldValues } from './ports/attributes-validator.js';

export interface ReadWorkFactsQuery {
  readonly typeId: string;
  /** Datos de la obra tal como los da un proveedor o como están guardados en su ficha. */
  readonly data: Readonly<Record<string, unknown>>;
}

/**
 * Datos propios de una obra (`facts`) según la definición de su tipo, con el mismo motor que
 * los atributos (ADR 014 y 084). Los datos vienen de fuera: lo que la definición no conoce, lo
 * vacío y lo que no encaja se descarta sin perder el resto.
 */
export class ReadWorkFacts {
  constructor(
    private readonly registry: TypeRegistry,
    private readonly validator: AttributesValidator,
  ) {}

  execute({ typeId, data }: ReadWorkFactsQuery): FieldValues {
    const fields = this.registry.find(typeId)?.work?.facts ?? [];
    const known = fields.flatMap(({ key }): [string, unknown][] => {
      const value = data[key];
      return value === null || value === undefined ? [] : [[key, value]];
    });
    const all = this.validator.validate(fields, Object.fromEntries(known));
    if (all.ok) return all.value;
    const invalid = new Set(all.error.issues.map((issue) => issue.path.split('.')[0]));
    const valid = this.validator.validate(
      fields,
      Object.fromEntries(known.filter(([key]) => !invalid.has(key))),
    );
    return valid.ok ? valid.value : {};
  }
}
