// API pública del módulo type-system: lo único que otros módulos pueden importar.
export {
  TypeSystemModule,
  createAttributesValidator,
  createTypeRegistry,
} from './type-system.module.js';
export { TYPE_REGISTRY } from './application/ports/type-registry.token.js';
export {
  ATTRIBUTES_VALIDATOR,
  type AttributesValidator,
  type FieldValues,
} from './application/ports/attributes-validator.js';
export { GetCollectionType } from './application/get-collection-type.use-case.js';
export {
  ValidateFieldValues,
  type ValidateFieldValuesCommand,
} from './application/validate-field-values.use-case.js';
export {
  ValidateItemAttributes,
  type ValidateItemAttributesCommand,
  type ValidatedAttributes,
} from './application/validate-item-attributes.use-case.js';
export { GetWorkDefinition } from './application/get-work-definition.use-case.js';
export { ReadWorkFacts } from './application/read-work-facts.use-case.js';
export { TypeRegistry } from './domain/type-registry.js';
export {
  findKind,
  type CollectionTypeDefinition,
  type WorkIdentifierScheme,
  type ConditionCatalog,
  type ItemKindDefinition,
  type WorkDefinition,
} from './domain/collection-type-definition.js';
export { STANDARD_GRADES } from './domain/condition-scales.js';
export {
  CUSTOM_FIELD_DATA_TYPES,
  isCustomFieldDataType,
  type CustomFieldDataType,
  type DataType,
  type FieldDefinition,
} from './domain/field-definition.js';
export { TYPE_SYSTEM_OPERATIONS } from './interface/type-system.openapi.js';
