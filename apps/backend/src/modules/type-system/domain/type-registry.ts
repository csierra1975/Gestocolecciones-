import type { CollectionTypeDefinition, WorkDefinition } from './collection-type-definition.js';
import { isCustomFieldDataType, OPTION_TYPES, type FieldDefinition } from './field-definition.js';

/**
 * Identificador de tipo, clase o campo: empieza por minúscula y sigue con letras, dígitos o
 * guion bajo. Se comprueba carácter a carácter, sin expresiones regulares.
 */
function isSlug(text: string): boolean {
  const isLower = (c: string) => c >= 'a' && c <= 'z';
  const isWord = (c: string) =>
    isLower(c) || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c === '_';
  if (!isLower(text.charAt(0))) return false;
  for (let i = 1; i < text.length; i++) if (!isWord(text.charAt(i))) return false;
  return true;
}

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
  if (!isSlug(type.id)) fail('id');
  if (!Number.isInteger(type.version) || type.version < 1) fail('version');
  if (type.kinds.length === 0) fail('sin clases de ítem');
  assertUnique(
    type.kinds.map((k) => k.kind),
    fail,
  );
  for (const kind of type.kinds) {
    if (!isSlug(kind.kind)) fail(`clase ${kind.kind}`);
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
    assertUnique(kind.condition.grades ?? [], fail);
    for (const field of kind.fields) assertValidField(field, fail);
  }
  if (type.work) assertValidWork(type.work, type, fail);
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

function assertValidWork(
  work: WorkDefinition,
  type: CollectionTypeDefinition,
  fail: (reason: string) => never,
): void {
  if (!type.kinds.some((k) => k.kind === work.kind)) fail(`obra de la clase ${work.kind}`);
  for (const fields of [work.facts, work.searchFilters]) {
    assertUnique(
      fields.map((f) => f.key),
      fail,
    );
    for (const field of fields) assertValidField(field, fail);
  }
  const facts = new Set(work.facts.map((f) => f.key));
  for (const key of work.subtitleFacts) if (!facts.has(key)) fail(`subtítulo con ${key}`);
  for (const key of work.identifiers ?? []) if (!facts.has(key)) fail(`identificador ${key}`);
  for (const key of work.groupings ?? []) if (!facts.has(key)) fail(`grupo por ${key}`);
}

function assertValidField(field: FieldDefinition, fail: (reason: string) => never): void {
  if (!isSlug(field.key)) fail(`campo ${field.key}`);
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
