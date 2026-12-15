import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';

export const itemNotFound = (): NotFoundError => new NotFoundError('item_not_found');
export const photoNotFound = (): NotFoundError => new NotFoundError('photo_not_found');
export const tooManyPhotos = (): ConflictError => new ConflictError('too_many_photos');

/** El fichero no vale: demasiado grande, de un tipo no admitido o imposible de decodificar. */
export const invalidPhoto = (code: 'too_large' | 'unsupported_type' | 'invalid_image') =>
  new ValidationError([{ path: 'file', code }]);
