import { expect, test, type Page } from '@playwright/test';
import { registerAndLogIn } from './support/accounts';

/**
 * Alta asistida. La API de los e2e no tiene credenciales de IGDB (sin llamadas a servicios
 * externos), así que se comprueba el aviso real de «no configurado» y, simulando las respuestas
 * de /metadata en el navegador, la precarga del formulario y la atribución.
 */

const SHADOW = {
  provider: 'igdb',
  externalId: '1001',
  title: 'Shadow of the Colossus',
  releaseYear: 2005,
  platformIds: [],
  coverUrl: null,
  sourceUrl: 'https://www.igdb.com/games/shadow-of-the-colossus',
  tags: ['Adventure', 'Fantasy'],
};

async function choose(page: Page, label: string | RegExp, option: string): Promise<void> {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function openNewItemForm(page: Page, prefix: string): Promise<void> {
  await registerAndLogIn(page, prefix);
  await page.getByRole('button', { name: 'Mis colecciones' }).click();
  await page.getByRole('link', { name: 'Mis colecciones' }).click();
  await page.getByRole('link', { name: 'Crear mi primera colección' }).click();
  await choose(page, /Tipo/, 'Videojuegos');
  await page.getByRole('textbox', { name: /Nombre/ }).fill('Asistida');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await page.getByRole('link', { name: 'Añadir el primer ítem' }).click();
}

test('sin proveedor configurado, el buscador lo avisa y el alta manual sigue funcionando', async ({
  page,
}) => {
  await openNewItemForm(page, 'sinproveedor');

  await page.getByRole('searchbox', { name: 'Título del juego' }).fill('shadow');
  await expect(
    page.getByText('Ahora mismo no podemos buscar juegos.', { exact: false }),
  ).toBeVisible();

  await choose(page, /Clase/, 'Juego');
  await page.getByRole('textbox', { name: /Título/ }).fill('Ico');
  await choose(page, /Plataforma/, 'PlayStation 2');
  await choose(page, /Formato/, 'Físico');
  await choose(page, /Estado general/, 'Bueno');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('heading', { name: 'Ico' })).toBeVisible();
});

test('elegir un juego del buscador precarga el formulario y cita al proveedor', async ({
  page,
}) => {
  await page.route('**/api/v1/metadata/search?**', (route) =>
    route.fulfill({ json: { provider: 'igdb', items: [SHADOW] } }),
  );
  await page.route('**/api/v1/metadata/games/igdb/1001', (route) =>
    route.fulfill({
      json: {
        ...SHADOW,
        summary: null,
        releaseDate: null,
        genres: [],
        developers: [],
        publishers: [],
      },
    }),
  );
  await openNewItemForm(page, 'asistida');

  await page.getByRole('searchbox', { name: 'Título del juego' }).fill('shadow');
  await expect(page.getByText('Datos de IGDB')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ver en IGDB' })).toHaveAttribute(
    'href',
    SHADOW.sourceUrl,
  );
  await page.getByRole('button', { name: 'Usar este juego: Shadow of the Colossus' }).click();

  await expect(page.getByText('Juego elegido: Shadow of the Colossus.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: /Título/ })).toHaveValue('Shadow of the Colossus');
  await expect(page.getByRole('combobox', { name: /Formato/ })).toBeVisible();
});
