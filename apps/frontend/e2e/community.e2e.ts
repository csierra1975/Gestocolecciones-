import { expect, test, type Browser, type Page } from '@playwright/test';
import { registerAndLogIn } from './support/accounts';

/**
 * Flujos entre dos personas. Cada una usa su navegador y su IP: el registro admite 5 altas cada
 * 15 minutos por IP.
 */
let nextIp = 10;

async function person(browser: Browser, prefix: string): Promise<{ page: Page; handle: string }> {
  nextIp += 1;
  const context = await browser.newContext({
    extraHTTPHeaders: { 'X-Forwarded-For': `203.0.113.${nextIp}` },
  });
  const page = await context.newPage();
  await registerAndLogIn(page, prefix);
  const handle = `${prefix}_${Date.now().toString(36)}`;
  await page.goto('/account/profile');
  await page.getByRole('textbox', { name: 'Alias' }).fill(handle);
  await page.getByRole('button', { name: /Guardar|Crear/ }).click();
  await expect(page.getByText('Perfil guardado.')).toBeVisible();
  return { page, handle };
}

async function choose(page: Page, label: string | RegExp, option: string): Promise<void> {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

/** Crea una colección con un juego y devuelve la dirección de la ficha del juego. */
async function catalogue(
  page: Page,
  name: string,
  visibility: 'Pública' | 'Privada',
): Promise<string> {
  await page.goto('/collections/new');
  await choose(page, /Tipo/, 'Videojuegos');
  await page.getByRole('textbox', { name: /Nombre/ }).fill(name);
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();

  // Nace privada: compartirla es un paso aparte, al editarla.
  if (visibility === 'Pública') {
    await page.getByRole('link', { name: 'Editar colección' }).click();
    await choose(page, /Quién la ve/, visibility);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }

  await page.getByRole('link', { name: 'Añadir el primer ítem' }).click();
  await choose(page, /Clase/, 'Juego');
  await page.getByRole('textbox', { name: /Título/ }).fill('Okami');
  await choose(page, /Plataforma/, 'PlayStation 2');
  await choose(page, /Formato/, 'Físico');
  await choose(page, /Región/, 'PAL');
  await choose(page, /Estado general/, 'Muy bueno');
  await page.getByRole('spinbutton', { name: /Precio de compra/ }).pressSequentially('987,65');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('heading', { name: 'Okami' })).toBeVisible();
  return page.url();
}

test('perfil y colección pública: otra persona la ve sin precios, sigue y escribe', async ({
  browser,
}) => {
  const owner = await person(browser, 'duena');
  await catalogue(owner.page, 'Vitrina PS2', 'Pública');
  const visitor = await person(browser, 'visita');

  await visitor.page.goto(`/u/${owner.handle}`);
  await visitor.page.getByRole('button', { name: 'Seguir', exact: true }).click();
  await expect(visitor.page.getByRole('button', { name: 'Dejar de seguir' })).toBeVisible();

  await visitor.page.getByRole('link', { name: 'Vitrina PS2' }).click();
  await expect(visitor.page.getByRole('heading', { name: 'Vitrina PS2' })).toBeVisible();
  await visitor.page.getByRole('link', { name: 'Okami' }).click();
  await expect(visitor.page.getByRole('heading', { name: 'Okami' })).toBeVisible();
  // El precio entero, no solo «987»: el email de la cabecera lleva la hora en milisegundos.
  await expect(visitor.page.getByText(/987,65/)).toHaveCount(0);

  await visitor.page.getByRole('textbox', { name: 'Escribe un comentario' }).fill('¡Qué joya!');
  await visitor.page.getByRole('button', { name: 'Comentar' }).click();
  await expect(visitor.page.getByText('¡Qué joya!')).toBeVisible();

  await visitor.page.goto(`/u/${owner.handle}`);
  await visitor.page.getByRole('link', { name: 'Enviar mensaje' }).click();
  await visitor.page.getByRole('textbox', { name: 'Mensaje' }).fill('Hola, ¿lo cambiarías?');
  await visitor.page.getByRole('button', { name: 'Enviar' }).click();
  await expect(visitor.page.getByText('Hola, ¿lo cambiarías?', { exact: true })).toBeVisible();

  await owner.page.goto('/messages');
  await owner.page.getByRole('link', { name: new RegExp(visitor.handle) }).click();
  await owner.page.getByRole('textbox', { name: 'Mensaje' }).fill('Claro, hablamos.');
  await owner.page.getByRole('button', { name: 'Enviar' }).click();
  await expect(owner.page.getByText('Claro, hablamos.', { exact: true })).toBeVisible();
});

test('una colección privada no la ve nadie más', async ({ browser }) => {
  const owner = await person(browser, 'reservada');
  await catalogue(owner.page, 'Secreta', 'Privada');
  const visitor = await person(browser, 'curiosa');

  await visitor.page.goto(`/u/${owner.handle}`);
  await expect(visitor.page.getByText(/no ha compartido ninguna colección/)).toBeVisible();
});

test('tablón: publicar un anuncio, verlo otra persona y cerrarlo', async ({ browser }) => {
  const seller = await person(browser, 'vende');
  const title = `Vendo Okami ${seller.handle}`;
  await seller.page.goto('/board/new');
  await seller.page.getByRole('textbox', { name: 'Título' }).fill(title);
  await seller.page.getByRole('button', { name: 'Publicar' }).click();
  await expect(seller.page.getByText(title)).toBeVisible();

  const buyer = await person(browser, 'compra');
  await buyer.page.goto('/board');
  await expect(buyer.page.getByText(title)).toBeVisible();

  await seller.page.goto('/board/mine');
  await seller.page.getByRole('button', { name: 'Cerrar anuncio' }).click();
  await expect(seller.page.getByText('Cerrado', { exact: true })).toBeVisible();
  await buyer.page.reload();
  await expect(buyer.page.getByRole('heading', { name: 'Tablón de anuncios' })).toBeVisible();
  await expect(buyer.page.getByText(title)).toHaveCount(0);
});

test('préstamos y lista de deseos', async ({ browser }) => {
  const { page } = await person(browser, 'presta');
  await catalogue(page, 'Estantería', 'Privada');
  await page.getByRole('link', { name: 'Prestar este ítem' }).click();
  await page.getByLabel('A quién se lo prestas').fill('Marta');
  await page.getByRole('button', { name: 'Prestar', exact: true }).click();
  await expect(page.getByText('Marta')).toBeVisible();
  await page.getByRole('button', { name: 'Marcar como devuelto' }).click();
  await expect(page.getByText('No tienes nada prestado.')).toBeVisible();
  await page.getByRole('button', { name: 'Historial' }).click();
  await expect(page.getByText('Marta')).toBeVisible();

  await page.goto('/wishlist');
  await page.getByLabel('Qué buscas').fill('Ico edición especial');
  await page.getByRole('button', { name: 'Añadir', exact: true }).click();
  await expect(page.getByText('Ico edición especial')).toBeVisible();
  await page.getByRole('button', { name: /Quitar/ }).click();
  await expect(page.getByText('Todavía no has anotado nada.')).toBeVisible();
});
