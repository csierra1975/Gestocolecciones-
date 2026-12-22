import type { Platform } from '../../data-access/collections/collections-api.service';

/*
 * Lo único que un agente puede leer de un ítem: datos públicos y notorios de la obra. Cada
 * respuesta se construye campo a campo (lista de lo permitido, nunca de lo prohibido): un dato
 * nuevo del ítem no sale hasta que alguien lo añada aquí a propósito. Fuera quedan precio y
 * lugar de compra, fechas, notas, estado y conservación de la copia, cantidad, etiquetas,
 * atributos y campos propios.
 */
export interface PublicGameData {
  readonly title: string;
  readonly kind: string;
  readonly platform: string | null;
  readonly releaseYear: number | null;
  readonly subtitle: string | null;
}

interface ItemLike {
  readonly title: string;
  readonly kind: string;
  readonly platformId: string | null;
  readonly work?: {
    readonly releaseYear: number | null;
    readonly subtitle: string | null;
  } | null;
}

export function publicGameData(item: ItemLike, platforms: readonly Platform[]): PublicGameData {
  return {
    title: item.title,
    kind: item.kind,
    platform: platforms.find((p) => p.id === item.platformId)?.name ?? null,
    releaseYear: item.work?.releaseYear ?? null,
    subtitle: item.work?.subtitle ?? null,
  };
}
