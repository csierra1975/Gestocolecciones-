import type {
  ExternalServiceUnavailableError,
  NotFoundError,
} from '../../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../../shared-kernel/domain/result.js';

export interface CatalogLinkRequest {
  readonly provider: string;
  readonly externalId: string;
  readonly typeId: string;
  readonly kind: string;
}

/**
 * Enlaza un ítem con la ficha compartida de su obra (ADR 005) a partir del juego elegido en
 * el alta asistida: trae la ficha del proveedor y la importa al catálogo si aún no está.
 */
export interface CatalogLinker {
  /** Si es un proveedor de metadatos registrado, esté configurado o no. */
  knows(provider: string): boolean;
  link(
    request: CatalogLinkRequest,
  ): Promise<
    Result<{ readonly catalogEntryId: string }, NotFoundError | ExternalServiceUnavailableError>
  >;
}

export const CATALOG_LINKER = Symbol('CatalogLinker');
