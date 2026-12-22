import { expect, test, type Page } from '@playwright/test';
import { registerAndLogIn } from './support/accounts';

/** Chromium aún no trae WebMCP sin flag: se imita la API del navegador y se guarda lo registrado. */
async function stubModelContext(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const tools = new Map<string, (input: object) => Promise<string>>();
    Object.assign(window, { agentTools: tools });
    Object.defineProperty(document, 'modelContext', {
      value: {
        registerTool: (
          tool: { name: string; execute: (input: object) => Promise<string> },
          { signal }: { signal: AbortSignal },
        ) => {
          tools.set(tool.name, tool.execute);
          signal.addEventListener('abort', () => tools.delete(tool.name));
        },
      },
    });
  });
}

type Tools = Window & { agentTools: Map<string, (input: object) => Promise<string>> };

const toolNames = (page: Page) =>
  page.evaluate(() => [...(window as unknown as Tools).agentTools.keys()]);

const call = async (page: Page, name: string, input: object = {}) =>
  JSON.parse(
    await page.evaluate(
      ([tool, args]) => {
        const execute = (window as unknown as Tools).agentTools.get(tool);
        if (!execute) throw new Error(`sin herramienta ${tool}`);
        return execute(args);
      },
      [name, input] as const,
    ),
  ) as Record<string, unknown>;

// El registro admite 5 altas cada 15 minutos por IP y las demás pruebas ya las usan.
test.use({ extraHTTPHeaders: { 'X-Forwarded-For': '198.51.100.88' } });

test('un agente rellena formularios sin guardar y no lee datos privados', async ({ page }) => {
  await stubModelContext(page);
  await registerAndLogIn(page, 'agente');
  expect(await toolNames(page)).toEqual([]);

  await page.getByRole('link', { name: /@example\.com/ }).click();
  await page.getByLabel('Ofrecer herramientas a agentes en este navegador').check();
  await expect.poll(async () => (await toolNames(page)).length).toBeGreaterThan(0);

  // La colección: el agente la rellena y la persona la guarda.
  expect(await call(page, 'fill_collection_form', { name: 'Retro agente' })).toMatchObject({
    filled: ['name'],
    saved: false,
  });
  await expect(page).toHaveTitle('Nueva colección · Gestocolecciones');
  await expect(page.getByRole('textbox', { name: /Nombre/ })).toHaveValue('Retro agente');
  expect(await call(page, 'list_my_collections')).toEqual({ collections: [] });
  await page.getByRole('combobox', { name: /Tipo/ }).click();
  await page.getByRole('option', { name: 'Videojuegos', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('heading', { name: 'Retro agente' })).toBeVisible();

  const { collections } = (await call(page, 'list_my_collections')) as {
    collections: { collectionId: string }[];
  };
  const collectionId = collections[0]?.collectionId ?? '';

  // El ítem: título y clase del agente; el precio y las notas, de la persona.
  expect(
    await call(page, 'fill_item_form', { collectionId, title: 'Ico', kind: 'game' }),
  ).toMatchObject({ filled: ['title', 'kind'], saved: false });
  await page.getByRole('combobox', { name: /Plataforma/ }).click();
  await page.getByRole('option', { name: 'PlayStation 2', exact: true }).click();
  await page.getByRole('combobox', { name: /Formato/ }).click();
  await page.getByRole('option', { name: 'Físico', exact: true }).click();
  await page.getByRole('combobox', { name: /Región/ }).click();
  await page.getByRole('option', { name: 'PAL', exact: true }).click();
  await page.getByRole('combobox', { name: /Estado general/ }).click();
  await page.getByRole('option', { name: 'Muy bueno', exact: true }).click();
  await page.getByRole('spinbutton', { name: /Precio de compra/ }).pressSequentially('987,65');
  await page.getByRole('textbox', { name: /Descripción/ }).fill('SECRETO no contar');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('heading', { name: 'Ico' })).toBeVisible();

  const found = await call(page, 'search_my_items', { collectionId });
  expect(found['items']).toEqual([
    {
      title: 'Ico',
      kind: 'game',
      platform: 'PlayStation 2',
      releaseYear: null,
      subtitle: null,
    },
  ]);
  expect(JSON.stringify(found)).not.toMatch(/987|SECRETO|very_good/);

  await call(page, 'fill_wishlist_form', { title: 'Okami' });
  await expect(page.getByLabel('Qué buscas')).toHaveValue('Okami');

  // Apagar retira las herramientas.
  await page.getByRole('link', { name: /@example\.com/ }).click();
  await page.getByLabel('Ofrecer herramientas a agentes en este navegador').uncheck();
  await expect.poll(async () => await toolNames(page)).toEqual([]);
});
