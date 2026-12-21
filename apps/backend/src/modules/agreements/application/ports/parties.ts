import type { ConflictError } from '../../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../../shared-kernel/domain/result.js';

/** Un ítem que se puede poner en un acuerdo (lo sabe `collections`). */
export interface AvailableItem {
  readonly id: string;
  readonly ownerId: string;
  readonly title: string;
  readonly hidden: boolean;
  readonly collectionPublic: boolean;
}

/** Ítems de las personas y sus reservas, a través de los casos de uso que exporta `collections`. */
export interface Inventory {
  /** Un ítem en propiedad y sin reservar, o null. */
  find(itemId: string): Promise<AvailableItem | null>;
  /** Reserva todos los ítems de esa persona para el acuerdo, o ninguno (409 `item_unavailable`). */
  reserve(
    agreementId: string,
    ownerId: string,
    itemIds: readonly string[],
  ): Promise<Result<void, ConflictError>>;
  /** Libera lo que reservaba el acuerdo (idempotente). */
  release(agreementId: string, itemIds: readonly string[]): Promise<void>;
  /** Entrega lo que reservaba el acuerdo: pasa a vendido (idempotente). */
  handOver(agreementId: string, itemIds: readonly string[]): Promise<void>;
}

export const INVENTORY = Symbol('AgreementsInventory');

export interface PersonRef {
  readonly userId: string;
  readonly handle: string;
  readonly displayName: string | null;
  /** Desde cuándo existe su perfil: las cuentas nuevas tienen límites más bajos. */
  readonly since: Date;
}

/** Perfiles públicos de las personas (lo sabe `profiles`). */
export interface Directory {
  findByHandle(handle: string): Promise<PersonRef | null>;
  find(userIds: readonly string[]): Promise<PersonRef[]>;
}

export const DIRECTORY = Symbol('AgreementsDirectory');

/** Si alguna de las dos personas bloquea a la otra (lo sabe `moderation`). */
export interface Blocks {
  areBlocked(firstId: string, secondId: string): Promise<boolean>;
}

export const BLOCKS = Symbol('AgreementsBlocks');
