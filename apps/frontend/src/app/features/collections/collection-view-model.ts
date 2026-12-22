import { providerSite } from './metadata-providers';
import type { CollectionType, ItemGrouping, ItemStatus } from '@gestocolecciones/contracts';
import type { ItemPage } from '../../data-access/api/generated/models/item-page';
import type { ItemQuery } from '../../data-access/collections/collections-api.service';
import { formatMoney, toMajorUnits } from '../../shared/format/money';

/** Ítem del listado: con la portada y el año de su obra y la clave de su grupo. */
export type ListedItem = ItemPage['items'][number];
export type ItemGroup = ItemPage['groups'][number];

export const COLLECTION_VIEWS = ['list', 'cards', 'covers'] as const;
export type CollectionView = (typeof COLLECTION_VIEWS)[number];

/** Datos que se pueden enseñar junto a cada portada, en el orden en que salen. */
export const CARD_FIELDS = [
  'setName',
  'authors',
  'platform',
  'releaseYear',
  'edition',
  'status',
  'condition',
  'value',
  'quantity',
] as const;
export type CardField = (typeof CARD_FIELDS)[number];
export const DEFAULT_CARD_FIELDS: readonly CardField[] = [
  'setName',
  'authors',
  'platform',
  'edition',
  'status',
  'value',
];

export const GROUPINGS: readonly ItemGrouping[] = [
  'setName',
  'authors',
  'platform',
  'releaseYear',
  'status',
  'value',
];

export interface SortOption {
  readonly value: string;
  readonly sort: NonNullable<ItemQuery['sort']>;
  readonly order: NonNullable<ItemQuery['order']>;
}

export const SORT_OPTIONS: readonly SortOption[] = [
  { value: 'newest', sort: 'createdAt', order: 'desc' },
  { value: 'oldest', sort: 'createdAt', order: 'asc' },
  { value: 'title', sort: 'title', order: 'asc' },
  { value: 'updated', sort: 'updatedAt', order: 'desc' },
  { value: 'platform', sort: 'platform', order: 'asc' },
  { value: 'yearNewest', sort: 'releaseYear', order: 'desc' },
  { value: 'yearOldest', sort: 'releaseYear', order: 'asc' },
  { value: 'status', sort: 'status', order: 'asc' },
  { value: 'valueHighest', sort: 'value', order: 'desc' },
  { value: 'valueLowest', sort: 'value', order: 'asc' },
];

/** Orden y grupo de la consulta: lo que se conserva al quitar los filtros. */
export type ItemArrangement = Pick<ItemQuery, 'sort' | 'order' | 'group'>;

export const arrangementOf = ({ sort, order, group }: ItemQuery): ItemArrangement => ({
  ...(sort ? { sort } : {}),
  ...(order ? { order } : {}),
  ...(group ? { group } : {}),
});

/** Los tipos sin plataformas (películas) no se ordenan ni agrupan por ellas. */
export const hasPlatforms = (type: CollectionType | null): boolean =>
  type?.kinds.some((kind) => kind.fields.some((field) => field.dataType === 'platform')) ?? false;

/** Datos de la ficha por los que solo se agrupan los tipos que lo declaran: cartas y libros. */
const WORK_GROUPINGS: readonly string[] = ['setName', 'authors'];

/** Lo que tiene un tipo de colección y otros no: decide qué opciones de vista se ofrecen. */
export interface TypeTraits {
  readonly platforms: boolean;
  /** Si hay fichas de obra: de ellas sale el año. */
  readonly works: boolean;
  /** Datos de la ficha por los que se agrupa: la expansión en las cartas, el autor en los libros. */
  readonly groupings: readonly string[];
}

export const traitsOf = (type: CollectionType | null): TypeTraits => ({
  platforms: hasPlatforms(type),
  works: Boolean(type?.work),
  groupings: type?.work?.groupings ?? [],
});

/** Si un orden, grupo o dato (`platform`, `setName`...) existe en el tipo de colección. */
export const offeredBy =
  ({ platforms, works, groupings }: TypeTraits) =>
  (option: string): boolean => {
    if (option === 'platform') return platforms;
    if (option === 'releaseYear') return works;
    return !WORK_GROUPINGS.includes(option) || groupings.includes(option);
  };

/** Quita del orden recordado lo que este tipo de colección no tiene. */
export function arrangementFor(
  arrangement: ItemArrangement,
  type: CollectionType | null,
): ItemArrangement {
  const offered = offeredBy(traitsOf(type));
  const { sort, order, group } = arrangement;
  return arrangementOf({
    ...(sort && !offered(sort) ? {} : { sort, order }),
    group: group && offered(group) ? group : undefined,
  });
}

export interface ItemSection {
  /** null si el listado no está agrupado. */
  readonly group: ItemGroup | null;
  readonly items: readonly ListedItem[];
}

/** Reparte los ítems cargados en sus grupos, en el orden de la API; solo los que ya tienen alguno. */
export function sectionsOf(
  items: readonly ListedItem[],
  groups: readonly ItemGroup[],
): ItemSection[] {
  if (groups.length === 0) return items.length > 0 ? [{ group: null, items }] : [];
  return groups
    .map((group) => ({ group, items: items.filter((item) => item.group === group.key) }))
    .filter((section) => section.items.length > 0);
}

/** Texto de un grupo: literal (plataforma, expansión, autor, año) o una clave de traducción con sus parámetros. */
export type GroupLabel =
  | { readonly text: string }
  | { readonly key: string; readonly params?: Readonly<Record<string, string>> };

export interface GroupLabelContext {
  readonly locale: string;
  readonly currency: string;
  readonly platformNames: ReadonlyMap<string, string>;
}

export function groupLabel(
  groupBy: ItemGrouping,
  key: string,
  { locale, currency, platformNames }: GroupLabelContext,
): GroupLabel {
  if (key === 'none') return { key: `items.groups.none.${groupBy}` };
  switch (groupBy) {
    case 'platform':
      return { text: platformNames.get(key) ?? key };
    case 'setName':
    case 'authors':
    case 'releaseYear':
      return { text: key };
    case 'status':
      return { key: `items.status.${key as ItemStatus}` };
    case 'value': {
      const [from = '', to = ''] = key.split('-');
      const bound = (minor: string): string =>
        new Intl.NumberFormat(locale, {
          style: 'currency',
          currency,
          maximumFractionDigits: 0,
        }).format(toMajorUnits({ amountMinor: Number(minor), currency }));
      if (!to) return { key: 'items.groups.valueFrom', params: { from: bound(from) } };
      if (from === '0') return { key: 'items.groups.valueTo', params: { to: bound(to) } };
      return { key: 'items.groups.valueRange', params: { from: bound(from), to: bound(to) } };
    }
  }
}

/** Datos de un ítem para su tarjeta: solo los elegidos y que tenga. */
export interface CardFacts {
  /** Expansión y número de la carta. */
  readonly setName: string | null;
  /** Autores y editorial del libro. */
  readonly authors: string | null;
  readonly platform: string | null;
  readonly releaseYear: number | null;
  readonly edition: string | null;
  readonly status: ItemStatus | null;
  readonly condition: string | null;
  readonly value: string | null;
  readonly quantity: number | null;
}

export function cardFacts(
  item: ListedItem,
  fields: readonly CardField[],
  { locale, platformNames }: Pick<GroupLabelContext, 'locale' | 'platformNames'>,
): CardFacts {
  const pick = <T>(field: CardField, value: T | null | undefined): T | null =>
    fields.includes(field) ? (value ?? null) : null;
  const edition: unknown = item.attributes['edition'];
  return {
    setName: pick('setName', item.work?.subtitle),
    authors: pick('authors', item.work?.subtitle),
    platform: pick('platform', item.platformId ? platformNames.get(item.platformId) : null),
    releaseYear: pick('releaseYear', item.work?.releaseYear),
    edition: pick('edition', typeof edition === 'string' && edition ? edition : null),
    status: pick('status', item.status),
    condition: pick('condition', item.condition?.grade),
    value: pick('value', item.purchasePrice ? formatMoney(item.purchasePrice, locale) : null),
    quantity: pick('quantity', item.quantity > 1 ? item.quantity : null),
  };
}

export interface ProviderCredit {
  readonly provider: string;
  readonly url: string | null;
}

export function creditsOf(items: readonly ListedItem[]): ProviderCredit[] {
  const providers = new Set(items.flatMap((item) => item.work?.provider ?? []));
  return [...providers].sort().map((provider) => ({ provider, url: providerSite(provider) }));
}
