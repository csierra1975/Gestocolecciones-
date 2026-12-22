import { Module } from '@nestjs/common';
import { GetCollectionType } from './application/get-collection-type.use-case.js';
import { GetWorkDefinition } from './application/get-work-definition.use-case.js';
import { ListCollectionTypes } from './application/list-collection-types.use-case.js';
import {
  ATTRIBUTES_VALIDATOR,
  type AttributesValidator,
} from './application/ports/attributes-validator.js';
import { TYPE_REGISTRY } from './application/ports/type-registry.token.js';
import { ReadWorkFacts } from './application/read-work-facts.use-case.js';
import { ValidateFieldValues } from './application/validate-field-values.use-case.js';
import { ValidateItemAttributes } from './application/validate-item-attributes.use-case.js';
import { BOARDGAMES_TYPE } from './domain/definitions/boardgames.js';
import { BOOKS_TYPE } from './domain/definitions/books.js';
import { MAGIC_CARDS_TYPE } from './domain/definitions/magic-cards.js';
import { MOVIES_TYPE } from './domain/definitions/movies.js';
import { POKEMON_CARDS_TYPE } from './domain/definitions/pokemon-cards.js';
import { VIDEOGAMES_TYPE } from './domain/definitions/videogames.js';
import { TypeRegistry } from './domain/type-registry.js';
import { ZodAttributesValidator } from './infrastructure/zod-attributes-validator.js';
import { CollectionTypesController } from './interface/collection-types.controller.js';

/** Tipos de colección registrados. Un tipo nuevo se añade aquí. */
export const createTypeRegistry = (): TypeRegistry =>
  new TypeRegistry()
    .register(VIDEOGAMES_TYPE)
    .register(MOVIES_TYPE)
    .register(POKEMON_CARDS_TYPE)
    .register(MAGIC_CARDS_TYPE)
    .register(BOOKS_TYPE)
    .register(BOARDGAMES_TYPE);

/** Validador de campos (adaptador Zod). Lo usan la composición y los tests de otros módulos. */
export const createAttributesValidator = (): AttributesValidator => new ZodAttributesValidator();

@Module({
  controllers: [CollectionTypesController],
  providers: [
    { provide: TYPE_REGISTRY, useFactory: createTypeRegistry },
    { provide: ATTRIBUTES_VALIDATOR, useFactory: createAttributesValidator },
    {
      provide: ListCollectionTypes,
      inject: [TYPE_REGISTRY],
      useFactory: (registry: TypeRegistry) => new ListCollectionTypes(registry),
    },
    {
      provide: GetCollectionType,
      inject: [TYPE_REGISTRY],
      useFactory: (registry: TypeRegistry) => new GetCollectionType(registry),
    },
    {
      provide: GetWorkDefinition,
      inject: [TYPE_REGISTRY],
      useFactory: (registry: TypeRegistry) => new GetWorkDefinition(registry),
    },
    {
      provide: ReadWorkFacts,
      inject: [TYPE_REGISTRY, ATTRIBUTES_VALIDATOR],
      useFactory: (registry: TypeRegistry, validator: AttributesValidator) =>
        new ReadWorkFacts(registry, validator),
    },
    {
      provide: ValidateFieldValues,
      inject: [ATTRIBUTES_VALIDATOR],
      useFactory: (validator: AttributesValidator) => new ValidateFieldValues(validator),
    },
    {
      provide: ValidateItemAttributes,
      inject: [TYPE_REGISTRY, ATTRIBUTES_VALIDATOR],
      useFactory: (registry: TypeRegistry, validator: AttributesValidator) =>
        new ValidateItemAttributes(registry, validator),
    },
  ],
  exports: [
    TYPE_REGISTRY,
    ATTRIBUTES_VALIDATOR,
    GetCollectionType,
    GetWorkDefinition,
    ReadWorkFacts,
    ValidateItemAttributes,
    ValidateFieldValues,
  ],
})
export class TypeSystemModule {}
