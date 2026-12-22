import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AgentDrafts, type AgentDraft } from '../../core/agent/agent-drafts';
import type { AgentTool } from '../../core/agent/model-context';
import { CollectionsApi } from '../../data-access/collections/collections-api.service';
import { CatalogSearch } from './catalog-search';
import { defineTool, type ToolDefinition } from './define-tool';
import {
  id,
  InvalidInput,
  objectSchema,
  optionalId,
  optionalText,
  stringSchema,
  text,
} from './tool-input';

const NOTHING_SAVED =
  'Nothing is saved: the person has to review the form and press the button themselves.';

/** Herramientas que rellenan un formulario de alta. Ninguna lo envía. */
export function fillTools(): AgentTool[] {
  const api = inject(CollectionsApi);
  const catalog = inject(CatalogSearch);
  const drafts = inject(AgentDrafts);
  const router = inject(Router);

  const fill = async (path: string, draft: AgentDraft) => {
    const result = drafts.offer(draft);
    // Con parámetros (p. ej. un deseo ligado a una ficha) se vuelve a la pantalla limpia.
    if (router.url !== path) {
      // Angular reutiliza el formulario de ítem entre colecciones sin recargarlo: se sale antes.
      if (/^\/collections\/[^/]+\/items\/new/.test(router.url)) {
        await router.navigateByUrl('/collections', { skipLocationChange: true });
      }
      await router.navigateByUrl(path);
    }
    const filled = await result;
    return filled ? { ...filled, saved: false, note: NOTHING_SAVED } : { error: 'form_not_ready' };
  };

  const definitions: ToolDefinition[] = [
    {
      name: 'fill_collection_form',
      description: `Opens the new collection form and fills it in. ${NOTHING_SAVED}`,
      inputSchema: objectSchema(
        {
          typeId: stringSchema('From list_collection_types.', 50),
          name: stringSchema('Collection name.'),
          currency: stringSchema('ISO 4217 code, for example EUR.', 3),
          description: stringSchema('Short description.', 2000),
        },
        ['name'],
      ),
      run: (input) => {
        const typeId = optionalText(input, 'typeId', 50);
        const currency = optionalText(input, 'currency', 3);
        const description = optionalText(input, 'description', 2000);
        return fill('/collections/new', {
          form: 'collection',
          name: text(input, 'name', 100),
          ...(typeId ? { typeId } : {}),
          ...(currency ? { currency } : {}),
          ...(description ? { description } : {}),
        });
      },
    },
    {
      name: 'fill_item_form',
      description: `Opens the new item form of a collection and fills in the work: title, kind and platform, optionally linked to a search_catalog result. ${NOTHING_SAVED}`,
      inputSchema: objectSchema(
        {
          collectionId: stringSchema('From list_my_collections.', 36),
          title: stringSchema('Title, if not taken from the catalogue.', 300),
          kind: stringSchema('Item kind from list_collection_types.', 50),
          platformId: stringSchema('Platform from list_collection_types.', 36),
          provider: stringSchema('From search_catalog, together with externalId.', 40),
          externalId: stringSchema('From search_catalog, together with provider.', 40),
        },
        ['collectionId'],
      ),
      run: async (input) => {
        const collectionId = id(input, 'collectionId');
        const title = optionalText(input, 'title', 300);
        const kind = optionalText(input, 'kind', 50);
        const platformId = optionalId(input, 'platformId');
        const provider = optionalText(input, 'provider', 40);
        const externalId = optionalText(input, 'externalId', 40);
        if (!provider !== !externalId) throw new InvalidInput('externalId');
        // Falla aquí si la colección no es suya.
        const collection = await firstValueFrom(api.getCollection(collectionId));
        const work =
          provider && externalId
            ? await catalog.details(collection.typeId, provider, externalId)
            : undefined;
        return fill(`/collections/${collectionId}/items/new`, {
          form: 'item',
          collectionId,
          ...(title ? { title } : {}),
          ...(kind ? { kind } : {}),
          ...(platformId ? { platformId } : {}),
          ...(work ? { work } : {}),
        });
      },
    },
    {
      name: 'fill_wishlist_form',
      description: `Opens the wishlist and writes a title in the new wish form. ${NOTHING_SAVED}`,
      inputSchema: objectSchema({ title: stringSchema('What the person wants.', 120) }, ['title']),
      run: (input) => fill('/wishlist', { form: 'wish', title: text(input, 'title', 120) }),
    },
  ];
  return definitions.map(defineTool);
}
