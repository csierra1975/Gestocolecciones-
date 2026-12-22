import { sessionResponseSchema } from '@gestocolecciones/contracts';
import { aUser } from '../../src/modules/identity/testing/user.builder.js';
import type { TestApp } from './test-app.js';

export const TEST_PASSPHRASE = 'caballo correcto pila grapa';

/**
 * Crea un usuario verificado, inicia sesión por la API y devuelve la cabecera de
 * autorización con su token de acceso.
 */
export async function signInAs(
  t: TestApp,
  user: { id: string; email: string; role?: 'user' | 'moderator' | 'admin' | 'superadmin' },
): Promise<{ authorization: string }> {
  await t.users.save(
    aUser()
      .withId(user.id)
      .withEmail(user.email)
      .withRole(user.role ?? 'user')
      .withPasswordHash(`hashed:${TEST_PASSPHRASE}`)
      .verified()
      .build(),
  );
  const res = await t.app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email: user.email, password: TEST_PASSPHRASE },
  });
  const { accessToken } = sessionResponseSchema.parse(res.json());
  return { authorization: `Bearer ${accessToken}` };
}
