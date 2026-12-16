import type { PipeTransform } from '@nestjs/common';
import { NotFoundError } from '../../domain/domain-error.js';
import { DomainException } from './domain-exception.js';

/** Un alias tiene como mucho 30 caracteres; se admite uno más por si llega con `@`. */
export const HANDLE_PARAM_MAX = 31;

/**
 * Alias de perfil en la ruta. Uno más largo que el máximo no puede existir: se responde 404
 * `profile_not_found` sin consultar nada, igual que un perfil inexistente.
 */
export class HandleParamPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (value.length > HANDLE_PARAM_MAX) {
      throw new DomainException(new NotFoundError('profile_not_found'));
    }
    return value;
  }
}
