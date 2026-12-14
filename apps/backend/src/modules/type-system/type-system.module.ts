import { Module } from '@nestjs/common';
import { GetCollectionType } from './application/get-collection-type.use-case.js';
import { ListCollectionTypes } from './application/list-collection-types.use-case.js';
import {
  ATTRIBUTES_VALIDATOR,
  type AttributesValidator,
} from './application/ports/attributes-validator.js';
import { TYPE_REGISTRY } from './application/ports/type-registry.token.js';
import { ValidateItemAttributes } from './application/validate-item-attributes.use-case.js';
import { VIDEOGAMES_TYPE } from './domain/definitions/videogames.js';
import { TypeRegistry } from './domain/type-registry.js';
import { ZodAttributesValidator } from './infrastructure/zod-attributes-validator.js';
import { CollectionTypesController } from './interface/collection-types.controller.js';

/** Tipos de colección registrados. Un tipo nuevo se añade aquí. */
export const createTypeRegistry = (): TypeRegistry => new TypeRegistry().register(VIDEOGAMES_TYPE);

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
      provide: ValidateItemAttributes,
      inject: [TYPE_REGISTRY, ATTRIBUTES_VALIDATOR],
      useFactory: (registry: TypeRegistry, validator: AttributesValidator) =>
        new ValidateItemAttributes(registry, validator),
    },
  ],
  exports: [TYPE_REGISTRY, ATTRIBUTES_VALIDATOR, GetCollectionType, ValidateItemAttributes],
})
export class TypeSystemModule {}
