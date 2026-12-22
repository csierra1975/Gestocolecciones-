import {
  createAttributesValidator,
  createTypeRegistry,
  GetWorkDefinition,
  ReadWorkFacts,
  type TypeRegistry,
} from '../../type-system/index.js';
import { WorkDescriber } from '../application/work-describer.js';

/** WorkDescriber con las definiciones reales de los tipos (o con las dadas). */
export function aWorkDescriber(registry: TypeRegistry = createTypeRegistry()): WorkDescriber {
  return new WorkDescriber(
    new GetWorkDefinition(registry),
    new ReadWorkFacts(registry, createAttributesValidator()),
  );
}
