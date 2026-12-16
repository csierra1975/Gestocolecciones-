/** Lo que los préstamos necesitan saber de los ítems (lo sabe `collections`). */
export interface LendableItem {
  readonly id: string;
  readonly ownerId: string;
  readonly title: string;
}

export interface Inventory {
  find(itemId: string): Promise<LendableItem | null>;
}

export const INVENTORY = Symbol('LoansInventory');

/** Quién es una persona (lo sabe `profiles`). */
export interface PersonRef {
  readonly handle: string;
  readonly displayName: string | null;
}

export interface Directory {
  find(userId: string): Promise<PersonRef | null>;
}

export const DIRECTORY = Symbol('LoansDirectory');
