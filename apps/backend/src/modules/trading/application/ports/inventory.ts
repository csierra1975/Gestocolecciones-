import type {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../../shared-kernel/domain/result.js';

/** Un ítem que se puede intercambiar (lo sabe `collections`). */
export interface InventoryItem {
  readonly id: string;
  readonly ownerId: string;
  readonly title: string;
  readonly typeId: string;
  readonly hidden: boolean;
  readonly collectionPublic: boolean;
}

/** Copia creada en la colección de quien recibe. */
export interface CopiedItem {
  readonly id: string;
  readonly collectionId: string;
  readonly ownerId: string;
}

/** Colecciones e ítems de las personas, a través de los casos de uso que exporta `collections`. */
export interface Inventory {
  /** Un ítem en propiedad, o null si no existe o ya no está en propiedad. */
  find(itemId: string): Promise<InventoryItem | null>;
  /** El tipo de una colección propia, o null si no existe o no es de esa persona. */
  collectionType(userId: string, collectionId: string): Promise<string | null>;
  copy(
    sourceItemId: string,
    targetUserId: string,
    targetCollectionId: string,
  ): Promise<Result<CopiedItem, NotFoundError | ValidationError>>;
  /** El ítem de quien lo da pasa a vendido. */
  release(itemId: string, ownerId: string): Promise<Result<void, NotFoundError | ConflictError>>;
  /** Deshace una entrega: el ítem vuelve a estar en propiedad (si el intercambio no se completa). */
  restore(itemId: string, ownerId: string): Promise<void>;
  /** Deshace una copia (si el intercambio no llega a completarse). */
  discard(copy: CopiedItem): Promise<void>;
}

export const INVENTORY = Symbol('Inventory');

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

export const DIRECTORY = Symbol('Directory');

/** Si alguna de las dos personas bloquea a la otra (lo sabe `moderation`). */
export interface Blocks {
  areBlocked(firstId: string, secondId: string): Promise<boolean>;
}

export const BLOCKS = Symbol('Blocks');

/** Denuncias contra una persona que la moderación confirmó (lo sabe `moderation`). */
export interface ConductRecord {
  confirmedReportsAgainst(userId: string): Promise<number>;
}

export const CONDUCT_RECORD = Symbol('ConductRecord');
