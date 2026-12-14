import type { CollectionTypeDefinition } from './collection-type-definition.js';
import { isCustomFieldDataType, OPTION_TYPES, type FieldDefinition } from './field-definition.js';

const SLUG = /^[a-z][a-zA-Z0-9_]*$/;

/**
 * Registro de tipos de colección. Añadir un tipo es registrar su definición, sin tocar el
 * núcleo. Una definición incoherente es un error de programación y se lanza al arrancar.
 */
export class TypeRegistry {
  private readonly types = new Map<string, CollectionTypeDefinition>();

  register(type: CollectionTypeDefinition): this {
    assertValidDefinition(type);
    if (this.types.has(type.id)) {
      throw new Error(`Tipo de colección duplicado: ${type.id}`);
    }
    this.types.set(type.id, type);
    return this;
  }

  find(id: string): CollectionTypeDefinition | undefined {
    return this.types.get(id);
  }

  list(): readonly CollectionTypeDefinition[] {
    return [...this.types.values()];
  }
}

function assertValidDefinition(type: CollectionTypeDefinition): void {
  const fail = (reason: string): never => {
    throw new Error(`Definición de tipo ${type.id} no válida: ${reason}`);
  };
  if (!SLUG.test(type.id)) fail('id');
  if (!Number.isInteger(type.version) || type.version < 1) fail('version');
  if (type.kinds.length === 0) fail('sin clases de ítem');
  assertUnique(
    type.kinds.map((k) => k.kind),
    fail,
  );
  for (const kind of type.kinds) {
    if (!SLUG.test(kind.kind)) fail(`clase ${kind.kind}`);
    assertUnique(
      kind.fields.map((f) => f.key),
      fail,
    );
    assertUnique(
      kind.condition.components.map((c) => c.value),
      fail,
    );
    assertUnique(
      kind.condition.defects.map((d) => d.value),
      fail,
    );
    for (const field of kind.fields) assertValidField(field, fail);
  }
  const templates = type.customFieldTemplates ?? [];
  assertUnique(
    templates.map((t) => t.key),
    fail,
  );
  for (const template of templates) {
    assertValidField(template, fail);
    if (!isCustomFieldDataType(template.dataType)) fail(`plantilla ${template.key}`);
  }
}

function assertValidField(field: FieldDefinition, fail: (reason: string) => never): void {
  if (!SLUG.test(field.key)) fail(`campo ${field.key}`);
  const needsOptions = OPTION_TYPES.includes(field.dataType);
  if (needsOptions && !field.options?.length) fail(`campo ${field.key} sin opciones`);
  if (!needsOptions && field.options) fail(`campo ${field.key} con opciones`);
  if (field.options) {
    assertUnique(
      field.options.map((o) => o.value),
      fail,
    );
  }
}

function assertUnique(values: readonly string[], fail: (reason: string) => never): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) fail(`${value} repetido`);
    seen.add(value);
  }
}
