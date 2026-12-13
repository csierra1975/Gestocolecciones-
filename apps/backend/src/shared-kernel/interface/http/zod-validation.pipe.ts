import type { PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';
import { ValidationError } from '../../domain/domain-error.js';
import { DomainException } from './domain-exception.js';

/**
 * Valida la entrada con un esquema Zod (usar esquemas estrictos para rechazar propiedades
 * desconocidas). Un fallo se responde como 400 Problem Details con la lista de campos.
 */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const parsed = this.schema.safeParse(value);
    if (parsed.success) {
      return parsed.data;
    }
    const issues = parsed.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      code: issue.code,
      message: issue.message,
    }));
    throw new DomainException(new ValidationError(issues));
  }
}
