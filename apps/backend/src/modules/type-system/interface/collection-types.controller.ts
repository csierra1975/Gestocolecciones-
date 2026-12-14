import { Controller, Get, Inject, Param } from '@nestjs/common';
import type { CollectionType, CollectionTypeList } from '@gestocolecciones/contracts';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { GetCollectionType } from '../application/get-collection-type.use-case.js';
import { ListCollectionTypes } from '../application/list-collection-types.use-case.js';
import { toCollectionTypeDto } from './collection-type.mapper.js';

/** Esquemas de los tipos de colección, para el formulario dinámico. */
@Controller('collection-types')
export class CollectionTypesController {
  constructor(
    @Inject(ListCollectionTypes) private readonly listTypes: ListCollectionTypes,
    @Inject(GetCollectionType) private readonly getType: GetCollectionType,
  ) {}

  @Get()
  list(): CollectionTypeList {
    return { items: this.listTypes.execute().map(toCollectionTypeDto) };
  }

  @Get(':typeId')
  get(@Param('typeId') typeId: string): CollectionType {
    return toCollectionTypeDto(unwrapOrThrow(this.getType.execute({ typeId })));
  }
}
