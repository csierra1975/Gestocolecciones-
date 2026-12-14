/** Comprueba que un ítem existe y es de la persona (lo implementa el módulo collections). */
export interface ItemAccess {
  isOwnedItem(query: { userId: string; collectionId: string; itemId: string }): Promise<boolean>;
}

export const ITEM_ACCESS = Symbol('ItemAccess');
