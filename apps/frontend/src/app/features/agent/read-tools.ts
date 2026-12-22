import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import type { AgentTool } from '../../core/agent/model-context';
import { CollectionsApi } from '../../data-access/collections/collections-api.service';
import { ShowcaseApi } from '../../data-access/showcase/showcase-api.service';
import { CatalogSearch } from './catalog-search';
import { publicGameData } from './public-data';
import { defineTool, readOnly, type ToolDefinition } from './define-tool';
import { id, InvalidInput, objectSchema, optionalText, stringSchema, text } from './tool-input';

/**
 * Pantallas a las que un agente puede llevar. Lista cerrada: quedan fuera la ficha de un ítem,
 * su edición y las estadísticas, que enseñan precios y notas a quien vea la pantalla, además de
 * la cuenta, los mensajes, los tratos y la moderación.
 */
export const SCREENS = {
  home: () => ['/'],
  collections: () => ['/collections'],
  new_collection: () => ['/collections', 'new'],
  collection: (collectionId: string) => ['/collections', collectionId],
  wishlist: () => ['/wishlist'],
  portal: () => ['/portal'],
  feed: () => ['/feed'],
  board: () => ['/board'],
  sets: () => ['/sets'],
  achievements: () => ['/achievements'],
  rules: () => ['/rules'],
  public_collection: (collectionId: string) => ['/c', collectionId],
  news: () => ['/news'],
  challenges: () => ['/challenges'],
} satisfies Record<string, (collectionId: string) => string[]>;

/** Herramientas de consulta y navegación. Se crean dentro de un contexto de inyección. */
export function readTools(): AgentTool[] {
  const api = inject(CollectionsApi);
  const showcase = inject(ShowcaseApi);
  const catalog = inject(CatalogSearch);
  const router = inject(Router);
  const transloco = inject(TranslocoService);
  const label = (key: string) => transloco.translate(key);
  // El cursor del servidor lleva dentro el título del último ítem, que puede estar oculto: el
  // agente recibe solo una referencia.
  const cursors = new Map<string, { collectionId: string; cursor: string }>();
  const remember = (collectionId: string, cursor: string | null): string | null => {
    if (!cursor) return null;
    const handle = `page-${String(cursors.size + 1)}`;
    cursors.set(handle, { collectionId, cursor });
    return handle;
  };
  const recall = (collectionId: string, handle: string | undefined): string | undefined => {
    if (handle === undefined) return undefined;
    const found = cursors.get(handle);
    if (found?.collectionId !== collectionId) throw new InvalidInput('cursor');
    return found.cursor;
  };

  const definitions: ToolDefinition[] = [
    {
      name: 'open_screen',
      description:
        'Opens a screen of the collection app. "collection" (mine) and "public_collection" (shared by someone) need collectionId.',
      inputSchema: objectSchema(
        {
          screen: { type: 'string', enum: Object.keys(SCREENS) },
          collectionId: stringSchema('Only for "collection" and "public_collection".', 36),
        },
        ['screen'],
      ),
      run: async (input) => {
        const screen = text(input, 'screen', 30);
        if (!Object.hasOwn(SCREENS, screen)) throw new InvalidInput('screen');
        const needsId = screen === 'collection' || screen === 'public_collection';
        const collectionId = needsId ? id(input, 'collectionId') : '';
        const commands = SCREENS[screen as keyof typeof SCREENS](collectionId);
        await router.navigate(commands);
        return { opened: screen };
      },
    },
    {
      name: 'list_my_collections',
      description: "Lists the signed-in person's collections (id, name and type).",
      inputSchema: objectSchema({}),
      annotations: readOnly,
      run: async () => {
        const collections = await firstValueFrom(api.listCollections());
        return {
          collections: collections.map((c) => ({
            collectionId: c.id,
            name: c.name,
            typeId: c.typeId,
          })),
        };
      },
    },
    {
      name: 'list_collection_types',
      description:
        'Lists collection types with their item kinds, and the game platforms. Use these ids to fill forms.',
      inputSchema: objectSchema({}),
      annotations: readOnly,
      run: async () => {
        const [types, platforms] = await Promise.all([
          firstValueFrom(api.listCollectionTypes()),
          firstValueFrom(api.listPlatforms()),
        ]);
        return {
          types: types.map((type) => ({
            typeId: type.id,
            name: label(type.labelKey),
            kinds: type.kinds.map((k) => ({ kind: k.kind, name: label(k.labelKey) })),
          })),
          platforms: platforms.map((p) => ({ platformId: p.id, name: p.name })),
        };
      },
    },
    {
      name: 'search_my_items',
      description:
        'Searches by title in one of my collections. Returns only public facts about each work: title, kind, platform and release year. Prices, notes and the state of my copy are never available.',
      inputSchema: objectSchema(
        {
          collectionId: stringSchema('From list_my_collections.', 36),
          text: stringSchema('Part of the title. Omit to list everything.', 200),
          cursor: stringSchema('nextCursor of the previous call.', 1000),
        },
        ['collectionId'],
      ),
      annotations: readOnly,
      run: async (input) => {
        const collectionId = id(input, 'collectionId');
        const q = optionalText(input, 'text', 200);
        const cursor = recall(collectionId, optionalText(input, 'cursor', 20));
        const [page, platforms] = await Promise.all([
          firstValueFrom(
            api.listItems(
              collectionId,
              { sort: 'title', order: 'asc', ...(q ? { q } : {}) },
              cursor,
            ),
          ),
          firstValueFrom(api.listPlatforms()),
        ]);
        return {
          // Los ocultos al compartir tampoco se entregan.
          items: page.items
            .filter((item) => !item.hidden)
            .map((item) => publicGameData(item, platforms)),
          nextCursor: remember(collectionId, page.nextCursor),
        };
      },
    },
    {
      name: 'get_public_collection',
      description:
        'Reads a collection that its owner shares publicly or by link: its name and public facts of each item.',
      inputSchema: objectSchema(
        {
          collectionId: stringSchema('Id from the /c/{id} address.', 36),
          cursor: stringSchema('nextCursor of the previous call.', 1000),
        },
        ['collectionId'],
      ),
      annotations: { ...readOnly, untrustedContentHint: true },
      run: async (input) => {
        const collectionId = id(input, 'collectionId');
        const [collection, page, platforms] = await Promise.all([
          firstValueFrom(showcase.collection(collectionId)),
          firstValueFrom(showcase.items(collectionId, optionalText(input, 'cursor', 1000))),
          firstValueFrom(api.listPlatforms()),
        ]);
        return {
          name: collection.name,
          items: page.items.map((item) => publicGameData(item, platforms)),
          nextCursor: page.nextCursor,
        };
      },
    },
    {
      name: 'search_catalog',
      description:
        'Searches the public catalogue of games, films, books or cards. Returns provider and externalId to use in fill_item_form.',
      inputSchema: objectSchema(
        {
          typeId: stringSchema('From list_collection_types.', 50),
          text: stringSchema('Title to search for.', 100),
        },
        ['typeId', 'text'],
      ),
      annotations: { ...readOnly, untrustedContentHint: true },
      run: async (input) => ({
        results: await catalog.search(text(input, 'typeId', 50), text(input, 'text', 100)),
      }),
    },
  ];
  return definitions.map(defineTool);
}
