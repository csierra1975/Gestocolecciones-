import { expect, test, type Page } from '@playwright/test';
import { registerAndLogIn } from './support/accounts';

/** Elige una opción de un desplegable de PrimeNG por su etiqueta accesible. */
async function choose(page: Page, label: string | RegExp, option: string): Promise<void> {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

test('crear una colección, dar de alta un juego a mano, encontrarlo y editarlo', async ({
  page,
}) => {
  await registerAndLogIn(page, 'coleccion');

  // Sin colecciones, la lista invita a crear la primera.
  await page.getByRole('button', { name: 'Mis colecciones' }).click();
  await page.getByRole('link', { name: 'Mis colecciones' }).click();
  await expect(page.getByText('Aún no tienes colecciones.')).toBeVisible();
  await page.getByRole('link', { name: 'Crear mi primera colección' }).click();

  await choose(page, /Tipo/, 'Videojuegos');
  await page.getByRole('textbox', { name: /Nombre/ }).fill('Retro PAL');
  await page.getByRole('button', { name: 'Guardar' }).click();

  await expect(page.getByRole('heading', { name: 'Retro PAL' })).toBeVisible();
  await expect(page.getByText('Esta colección aún no tiene ítems.')).toBeVisible();

  // Alta manual: la clase decide los campos específicos.
  await page.getByRole('link', { name: 'Añadir el primer ítem' }).click();
  await choose(page, /Clase/, 'Juego');
  await page.getByRole('textbox', { name: /Título/ }).fill('Shadow of the Colossus');
  await choose(page, /Plataforma/, 'PlayStation 2');
  await choose(page, /Formato/, 'Físico');
  await choose(page, /Región/, 'PAL');
  await choose(page, /Estado general/, 'Muy bueno');
  await page.getByRole('spinbutton', { name: /Precio de compra/ }).pressSequentially('25,50');
  await page.getByRole('button', { name: 'Guardar' }).click();

  // La ficha muestra lo guardado, traducido y con formato del idioma.
  await expect(page.getByRole('heading', { name: 'Shadow of the Colossus' })).toBeVisible();
  await expect(page.getByText('PlayStation 2')).toBeVisible();
  await expect(page.getByText('Muy bueno')).toBeVisible();
  await expect(page.getByText(/25,50\s€/)).toBeVisible();

  // Vuelta a la colección: aparece en el listado y los filtros lo encuentran.
  await page.getByRole('link', { name: 'Retro PAL' }).click();
  await expect(page.getByRole('link', { name: 'Shadow of the Colossus' })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Buscar por título' }).fill('ico');
  await expect(page.getByText('Ningún ítem coincide con los filtros.')).toBeVisible();
  await page.getByRole('button', { name: 'Quitar filtros' }).click();
  await choose(page, /Clase/, 'Juego');
  await choose(page, 'Región', 'PAL');
  await expect(page.getByRole('link', { name: 'Shadow of the Colossus' })).toBeVisible();

  // En tarjetas, agrupado por plataforma, y al recargar sigue igual.
  await page.getByRole('button', { name: 'Tarjetas' }).click();
  await choose(page, 'Agrupar por', 'Plataforma');
  await expect(page.getByRole('heading', { name: /PlayStation 2/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Tarjetas' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('heading', { name: /PlayStation 2/ })).toBeVisible();
  await expect(page.getByText(/25,50\s€/)).toBeVisible();

  // En portadas, un toque enseña los datos y el enlace a la ficha.
  await page.getByRole('button', { name: 'Portadas' }).click();
  await page.getByRole('button', { name: 'Shadow of the Colossus' }).press('Enter');

  // Edición con bloqueo optimista: cambia el estado y se refleja en la ficha.
  await page.getByRole('link', { name: 'Shadow of the Colossus' }).click();
  await page.getByRole('link', { name: 'Editar' }).click();
  await choose(page, /^Estado \(obligatorio\)/, 'Lo quiero');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('heading', { name: 'Shadow of the Colossus' })).toBeVisible();
  await expect(page.getByText('Lo quiero')).toBeVisible();
});

test('la colección de otra persona responde como si no existiera', async ({ page }) => {
  await registerAndLogIn(page, 'ajena');
  await page.goto('/collections/0194a000-0000-7000-8000-00000000dead');
  await expect(page.getByText('Esta colección no existe o no es tuya.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCount(0);
});
