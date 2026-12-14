import type { PipeTransform } from '@nestjs/common';
import { NotFoundError } from '../../domain/domain-error.js';
import { DomainException } from './domain-exception.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Id de recurso en la ruta. Un id mal formado no puede existir: se responde 404 con el código
 * indicado, igual que un recurso inexistente o ajeno.
 */
export class UuidParamPipe implements PipeTransform<string, string> {
  constructor(private readonly notFoundCode = 'not_found') {}

  transform(value: string): string {
    if (!UUID.test(value)) {
      throw new DomainException(new NotFoundError(this.notFoundCode));
    }
    return value.toLowerCase();
  }
}
