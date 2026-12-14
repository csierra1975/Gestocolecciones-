import { expect, test } from '@playwright/test';
import { waitForEmailLink } from './support/mailpit';

const CORRECT_HORSE = 'caballo correcto pila grapa';

/** Email único por ejecución: el registro limita los envíos por dirección. */
const uniqueEmail = (prefix: string) => `${prefix}-${Date.now()}@example.com`;

test('registro, verificación por email, login y sesión que sobrevive a la recarga', async ({
  page,
}) => {
  const email = uniqueEmail('registro');

  // Una zona privada sin sesión lleva al login y recuerda adónde volver.
  await page.goto('/account');
  await expect(page).toHaveURL(/\/auth\/login\?returnUrl=%2Faccount$/);

  await page.getByRole('link', { name: 'Crear una cuenta' }).click();
  await expect(page).toHaveURL(/\/auth\/register$/);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Contraseña nueva').fill(CORRECT_HORSE);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByText(/Revisa tu correo/)).toBeVisible();

  // Sin verificar, el login avisa y ofrece reenviar el email.
  await page.goto('/auth/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(CORRECT_HORSE);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('Tienes que verificar tu email antes de entrar.')).toBeVisible();

  await page.goto(await waitForEmailLink(email, '/auth/verify-email'));
  await expect(page.getByText('Email verificado. Ya puedes iniciar sesión.')).toBeVisible();

  await page.getByRole('main').getByRole('link', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL(/\/auth\/login$/);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(CORRECT_HORSE);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('link', { name: email })).toBeVisible();

  // El token de acceso vive en memoria: tras recargar, la sesión se restaura con la cookie.
  await page.goto('/account');
  await expect(page.getByRole('heading', { name: 'Mi cuenta' })).toBeVisible();
  await expect(page.getByRole('main').getByText(email)).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
  await page.goto('/account');
  await expect(page).toHaveURL(/\/auth\/login/);
});

test('el login con una contraseña incorrecta muestra un error genérico', async ({ page }) => {
  await page.goto('/auth/login');
  await page.getByLabel('Email', { exact: true }).fill(uniqueEmail('nadie'));
  await page.getByLabel('Contraseña', { exact: true }).fill('no es la buena frase');
  await page.getByRole('button', { name: 'Entrar' }).click();

  await expect(page.getByText('El email o la contraseña no son correctos.')).toBeVisible();
  await expect(page).toHaveURL(/\/auth\/login/);
});
