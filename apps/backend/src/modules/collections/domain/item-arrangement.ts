import { ITEM_STATUSES, type ItemStatus } from './item.js';
import {
  ITEM_SORT_FIELDS,
  searchable,
  type ItemCursor,
  type ItemSort,
  type ItemSortField,
  type SortDirection,
} from './item-specification.js';

/** Datos por los que se puede agrupar una colección; también sirven para ordenarla. */
export const ITEM_GROUPINGS = [
  'platform',
  'releaseYear',
  'setName',
  'authors',
  'status',
  'value',
] as const;
export type ItemGrouping = (typeof ITEM_GROUPINGS)[number];
export type ItemArrangeField = ItemSortField | ItemGrouping;

export interface ItemArrangement {
  readonly sort: { readonly field: ItemArrangeField; readonly direction: SortDirection };
  readonly groupBy: ItemGrouping | null;
}

/**
 * Lo justo de un ítem para colocarlo en el listado. El nombre de la plataforma, el año, la
 * expansión y el autor de la obra y el precio en la moneda de la colección vienen de otros módulos;
 * null si no se conocen.
 */
export interface ArrangeableItem {
  readonly id: string;
  readonly title: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly status: ItemStatus;
  readonly platform: { readonly id: string; readonly name: string } | null;
  readonly releaseYear: number | null;
  /** Expansión de la obra (cartas). */
  readonly setName: string | null;
  /** Primer autor de la obra (libros): un libro va en un solo grupo. */
  readonly author: string | null;
  readonly valueMinor: number | null;
}

export interface ItemGroup {
  readonly key: string;
  readonly count: number;
}

export interface ArrangedPage {
  readonly entries: readonly { readonly id: string; readonly group: string | null }[];
  /** Todos los grupos del listado en su orden, no solo los de la página. */
  readonly groups: readonly ItemGroup[];
  readonly next: ItemCursor | null;
}

/** Clave del grupo de los ítems sin el dato. */
export const NO_GROUP = 'none';

/** Límites de los tramos de precio, en unidades mínimas de la moneda de la colección. */
const VALUE_BOUNDS = [0, 1_000, 2_500, 5_000, 10_000, 25_000] as const;

/** Sentido de los grupos cuando no son también el criterio de orden. */
const GROUP_DIRECTIONS: Readonly<Record<ItemGrouping, SortDirection>> = {
  platform: 'asc',
  releaseYear: 'desc',
  setName: 'asc',
  authors: 'asc',
  status: 'asc',
  value: 'desc',
};

type Key = string | number | null;

/** El repositorio solo sabe ordenar por sus columnas; el resto se coloca con `arrangeItems`. */
export function isStoredSort(sort: ItemArrangement['sort']): sort is ItemSort {
  return (ITEM_SORT_FIELDS as readonly string[]).includes(sort.field);
}

/** Si el repositorio puede seguir desde este cursor: por fecha, solo vale la fecha ISO que él escribe. */
export function isStoredCursor(cursor: ItemCursor, field: ItemSortField): boolean {
  if (field === 'title') return true;
  const date = new Date(cursor.value);
  return !Number.isNaN(date.getTime()) && date.toISOString() === cursor.value;
}

/**
 * Ordena y agrupa los ítems de una colección y devuelve la página que sigue a `after`. Lo que no
 * tiene el dato va siempre al final, en los dos sentidos. null si el cursor no es de aquí.
 */
export function arrangeItems(
  items: readonly ArrangeableItem[],
  arrangement: ItemArrangement,
  page: { readonly limit: number; readonly after?: ItemCursor },
): ArrangedPage | null {
  const { sort, groupBy } = arrangement;
  const after = page.after ? parsePosition(page.after) : undefined;
  if (after === null) return null;

  const groupDirection =
    groupBy === null || groupBy === sort.field ? sort.direction : GROUP_DIRECTIONS[groupBy];
  const compare = (a: Position, b: Position): number =>
    compareKeys(a.group, b.group, groupDirection) ||
    compareKeys(a.sort, b.sort, sort.direction) ||
    compareKeys(a.id, b.id, sort.direction);

  const placed = items
    .map((item) => ({
      id: item.id,
      group: groupBy ? groupRank(item, groupBy) : null,
      sort: sortKey(item, sort.field),
      key: groupBy ? groupKey(item, groupBy) : null,
    }))
    .sort(compare);

  const counts = new Map<string, number>();
  for (const { key } of placed) if (key !== null) counts.set(key, (counts.get(key) ?? 0) + 1);

  const rest = after ? placed.filter((position) => compare(position, after) > 0) : placed;
  const shown = rest.slice(0, page.limit);
  const last = rest.length > page.limit ? shown.at(-1) : undefined;
  return {
    entries: shown.map(({ id, key }) => ({ id, group: key })),
    groups: [...counts].map(([key, count]) => ({ key, count })),
    next: last ? { value: JSON.stringify([last.group, last.sort]), id: last.id } : null,
  };
}

interface Position {
  readonly id: string;
  readonly group: Key;
  readonly sort: Key;
}

function parsePosition(cursor: ItemCursor): Position | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(cursor.value);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length !== 2) return null;
  const [group, sort] = parsed as unknown[];
  return isKey(group) && isKey(sort) ? { id: cursor.id, group, sort } : null;
}

const isKey = (value: unknown): value is Key =>
  value === null || typeof value === 'string' || typeof value === 'number';

function compareKeys(a: Key, b: Key, direction: SortDirection): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return (a < b ? -1 : 1) * (direction === 'asc' ? 1 : -1);
}

function sortKey(item: ArrangeableItem, field: ItemArrangeField): Key {
  switch (field) {
    case 'createdAt':
    case 'updatedAt':
      return item[field].toISOString();
    case 'title':
      return searchable(item.title);
    case 'platform':
      // Con el id detrás, dos plataformas que se llamen igual no se mezclan.
      return item.platform ? `${searchable(item.platform.name)} ${item.platform.id}` : null;
    case 'releaseYear':
      return item.releaseYear;
    case 'setName':
      return nameKey(item.setName);
    case 'authors':
      return nameKey(item.author);
    case 'status':
      return ITEM_STATUSES.indexOf(item.status);
    case 'value':
      return item.valueMinor;
  }
}

/** Con el nombre exacto detrás, cada grupo es un solo nombre. */
const nameKey = (name: string | null): string | null =>
  name ? `${searchable(name)} ${name}` : null;

const groupRank = (item: ArrangeableItem, groupBy: ItemGrouping): Key =>
  groupBy === 'value' ? valueBand(item.valueMinor) : sortKey(item, groupBy);

function groupKey(item: ArrangeableItem, groupBy: ItemGrouping): string {
  switch (groupBy) {
    case 'platform':
      return item.platform?.id ?? NO_GROUP;
    case 'releaseYear':
      return item.releaseYear === null ? NO_GROUP : String(item.releaseYear);
    case 'setName':
      return item.setName ?? NO_GROUP;
    case 'authors':
      return item.author ?? NO_GROUP;
    case 'status':
      return item.status;
    case 'value': {
      const band = valueBand(item.valueMinor);
      if (band === null) return NO_GROUP;
      return `${String(VALUE_BOUNDS[band])}-${String(VALUE_BOUNDS[band + 1] ?? '')}`;
    }
  }
}

function valueBand(valueMinor: number | null): number | null {
  if (valueMinor === null) return null;
  return Math.max(
    0,
    VALUE_BOUNDS.findLastIndex((bound) => valueMinor >= bound),
  );
}
