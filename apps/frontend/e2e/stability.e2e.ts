import { expect, test, type Locator } from '@playwright/test';

/** Tamaño de maquetación: no cuenta `transform`, que mueve el botón sin empujar nada. */
const sizeOf = (locator: Locator) =>
  locator.evaluate((e: HTMLElement) => [e.offsetWidth, e.offsetHeight]);

test('un botón no cambia de tamaño al pasar por encima, al pulsarlo ni al cargar', async ({
  page,
}) => {
  // La respuesta se retiene para ver el botón cargando.
  let respond = (): void => undefined;
  const held = new Promise<void>((resolve) => (respond = resolve));
  await page.route('**/api/v1/auth/password/forgot', async (route) => {
    await held;
    await route.fulfill({ status: 202 });
  });
  await page.goto('/auth/forgot-password');
  await page.getByLabel('Email', { exact: true }).fill('ana@example.com');

  const button = page.locator('form p-button button');
  // Con el ancho de su contenido, para que se note si crece por el spinner.
  await page.addStyleTag({ content: 'form p-button { align-self: flex-start; }' });
  const atRest = await sizeOf(button);

  await button.hover();
  expect(await sizeOf(button)).toEqual(atRest);
  await page.mouse.down();
  expect(await sizeOf(button)).toEqual(atRest);
  await page.mouse.up();

  await expect(button).toHaveClass(/p-button-loading/);
  await expect(button.locator('.p-button-loading-icon')).toBeVisible();
  expect(await sizeOf(button)).toEqual(atRest);
  respond();
});
