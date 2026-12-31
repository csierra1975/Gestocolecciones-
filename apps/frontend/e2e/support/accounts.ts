import { expect, type Page } from '@playwright/test';
import { randomInt } from 'node:crypto';
import { waitForEmailLink } from './mailpit';

export const CORRECT_HORSE = 'caballo correcto pila grapa';

/** Email único por ejecución: el registro limita los envíos por dirección. */
export const uniqueEmail = (prefix: string) => `${prefix}-${Date.now()}@example.com`;

/**
 * IP de cliente distinta en cada llamada. El registro admite 5 altas cada 15 minutos por IP: con
 * una sola, el reintento de una prueba agota el cupo y hace fallar a las siguientes.
 */
const uniqueClientIp = () => `10.${[0, 0, 0].map(() => randomInt(256)).join('.')}`;

/** Registra una cuenta nueva, la verifica con el enlace del email e inicia sesión. */
export async function registerAndLogIn(page: Page, prefix: string): Promise<string> {
  const email = uniqueEmail(prefix);
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': uniqueClientIp() });
  await page.goto('/auth/register');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Contraseña nueva').fill(CORRECT_HORSE);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByText(/Revisa tu correo/)).toBeVisible();

  await page.goto(await waitForEmailLink(email, '/auth/verify-email'));
  await expect(page.getByText('Email verificado. Ya puedes iniciar sesión.')).toBeVisible();

  await page.goto('/auth/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(CORRECT_HORSE);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Mensajes' })).toBeVisible();
  return email;
}
