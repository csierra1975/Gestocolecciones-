import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { problemDetailsSchema } from '@gestocolecciones/contracts';
import {
  generateAccessTokenKeys,
  JoseAccessTokens,
} from '../src/modules/identity/infrastructure/jose-access-tokens.js';
import type { ApiOperation, HttpMethod } from '../src/openapi/api-operation.js';
import { API_OPERATIONS } from '../src/openapi/api-operations.js';
import { signInAs } from './support/auth.js';
import { createTestApp, testConfig, type TestApp } from './support/test-app.js';

/*
 * Red de seguridad de la autorización (#144): cada operación de la API tiene que estar
 * clasificada y probada. Si se añade un endpoint sin decidir quién puede usarlo, este test falla.
 */

type Key = `${HttpMethod} ${string}`;
const keyOf = (op: ApiOperation): Key => `${op.method} ${op.path}`;

/** Rutas restringidas por rol (`@Roles`) y los roles que las abren. */
const ROLE_RESTRICTED: Readonly<Record<Key, readonly ('moderator' | 'admin' | 'superadmin')[]>> = {
  'post /challenges': ['admin'],
  'get /admin/access': ['superadmin'],
  'put /admin/access/roles': ['superadmin'],
  'get /moderation/reports': ['moderator', 'admin'],
  'get /moderation/reports/{id}': ['moderator', 'admin'],
  'post /moderation/reports/{id}/resolve': ['moderator', 'admin'],
  'get /moderation/audit': ['admin'],
  'get /admin/news/sources': ['admin'],
  'post /admin/news/sources': ['admin'],
  'delete /admin/news/sources/{id}': ['admin'],
  'post /admin/news/sources/{id}/refresh': ['admin'],
};

/**
 * Cómo se protege cada operación con sesión que no es de rol:
 * - `own-scope`: solo usa a la persona del token (sus listas, crear lo suyo, datos globales).
 * - el nombre de un spec: recibe ids de recursos y ese spec prueba que una persona ajena no
 *   los alcanza (404) o no puede actuar (403).
 * Lo que cuelga de /collections lo cubre `ownership-isolation.e2e-spec.ts` con su propio test.
 */
const OWNERSHIP: Readonly<Record<Key, 'own-scope' | `${string}.e2e-spec.ts`>> = {
  'get /me': 'own-scope',
  'get /me/profile': 'own-scope',
  'get /me/two-factor': 'own-scope',
  'get /me/passkeys': 'own-scope',
  'post /me/passkeys/registration/options': 'own-scope',
  'post /me/passkeys/registration/verify': 'own-scope',
  'delete /me/passkeys/{id}': 'auth-passkeys.e2e-spec.ts',
  'get /me/oauth': 'own-scope',
  'post /me/oauth/{provider}/link': 'own-scope',
  'delete /me/oauth/{provider}': 'own-scope',
  'post /me/two-factor/totp/setup': 'own-scope',
  'post /me/two-factor/totp/confirm': 'own-scope',
  'post /me/two-factor/totp/disable': 'own-scope',
  'post /me/two-factor/recovery-codes': 'own-scope',
  'put /me/profile': 'own-scope',
  'get /me/feed': 'own-scope',
  'get /me/blocks': 'own-scope',
  'get /me/achievements': 'own-scope',
  'put /me/achievements/{code}': 'achievements.e2e-spec.ts',
  'get /challenges/{id}/me': 'own-scope',
  'post /challenges/{id}/entries': 'challenges.e2e-spec.ts',
  'post /challenges/{id}/votes': 'challenges.e2e-spec.ts',
  'get /collections/{collectionId}/items/{itemId}/market-value': 'valuation.e2e-spec.ts',
  'get /collections/{collectionId}/value-history': 'valuation.e2e-spec.ts',
  'get /me/notification-preferences': 'own-scope',
  'put /me/notification-preferences': 'own-scope',
  'get /me/notifications': 'own-scope',
  'post /me/notifications/read': 'own-scope',
  'get /me/notifications/stream': 'own-scope',
  'put /me/notifications/{id}/read': 'notifications.e2e-spec.ts',
  'get /me/ads': 'own-scope',
  'post /me/ads': 'own-scope',
  'post /me/ads/{id}/close': 'board.e2e-spec.ts',
  'delete /me/ads/{id}': 'board.e2e-spec.ts',
  'get /me/conversations': 'own-scope',
  'post /me/conversations': 'messaging.e2e-spec.ts',
  'get /me/conversations/{id}/messages': 'messaging.e2e-spec.ts',
  'post /me/conversations/{id}/messages': 'messaging.e2e-spec.ts',
  'post /me/conversations/{id}/read': 'messaging.e2e-spec.ts',
  'get /me/loans': 'own-scope',
  'post /me/loans': 'loans.e2e-spec.ts',
  'post /me/loans/{id}/return': 'loans.e2e-spec.ts',
  'get /me/sets': 'own-scope',
  'post /me/sets': 'sets.e2e-spec.ts',
  'get /me/sets/{id}': 'sets.e2e-spec.ts',
  'put /me/sets/{id}': 'sets.e2e-spec.ts',
  'delete /me/sets/{id}': 'sets.e2e-spec.ts',
  'get /me/agreements': 'own-scope',
  'post /me/agreements': 'agreements.e2e-spec.ts',
  'get /me/agreements/{id}': 'agreements.e2e-spec.ts',
  'post /me/agreements/{id}/accept': 'agreements.e2e-spec.ts',
  'post /me/agreements/{id}/reject': 'agreements.e2e-spec.ts',
  'post /me/agreements/{id}/cancel': 'agreements.e2e-spec.ts',
  'post /me/agreements/{id}/confirm': 'agreements.e2e-spec.ts',
  'get /me/trades': 'own-scope',
  'post /me/trades': 'trading.e2e-spec.ts',
  'get /me/trades/{id}': 'trading.e2e-spec.ts',
  'post /me/trades/{id}/accept': 'trading.e2e-spec.ts',
  'post /me/trades/{id}/reject': 'trading.e2e-spec.ts',
  'post /me/trades/{id}/cancel': 'trading.e2e-spec.ts',
  'post /me/trades/{id}/confirm': 'trading.e2e-spec.ts',
  'post /me/trades/{id}/review': 'trading.e2e-spec.ts',
  'get /me/wishlist': 'own-scope',
  'post /me/wishlist': 'own-scope',
  'delete /me/wishlist/{id}': 'wishlist.e2e-spec.ts',
  'get /profiles/{handle}/block': 'own-scope',
  'put /profiles/{handle}/block': 'moderation.e2e-spec.ts',
  'delete /profiles/{handle}/block': 'own-scope',
  'get /profiles/{handle}/follow': 'own-scope',
  'put /profiles/{handle}/follow': 'moderation.e2e-spec.ts',
  'delete /profiles/{handle}/follow': 'own-scope',
  'post /reports': 'moderation.e2e-spec.ts',
  'post /social/{kind}/{targetId}/comments': 'social.e2e-spec.ts',
  'delete /social/comments/{commentId}': 'social.e2e-spec.ts',
  'get /social/{kind}/{targetId}/like': 'own-scope',
  'put /social/{kind}/{targetId}/like': 'social.e2e-spec.ts',
  'delete /social/{kind}/{targetId}/like': 'own-scope',
  'get /social/{kind}/{targetId}/rating': 'own-scope',
  'put /social/{kind}/{targetId}/rating': 'social.e2e-spec.ts',
  'delete /social/{kind}/{targetId}/rating': 'own-scope',
  'get /barcodes/{barcode}': 'own-scope',
  'put /barcodes/{barcode}': 'barcodes.e2e-spec.ts',
  'get /catalog/entries/{entryId}': 'own-scope',
  'get /metadata/search': 'own-scope',
  'get /metadata/games/{provider}/{externalId}': 'own-scope',
  'post /metadata/cover-identifications': 'own-scope',
  'post /metadata/voice-identifications': 'own-scope',
  'get /metadata/types/{typeId}/search': 'own-scope',
  'get /metadata/types/{typeId}/works/{provider}/{externalId}': 'own-scope',
};

const ANY_ID = '00000000-0000-7000-8000-0000000000ff';
/** Una URL concreta para la ruta: los parámetros no importan, el guard actúa antes. */
const urlOf = (op: ApiOperation) => `/api/v1${op.path.replace(/\{[^}]+\}/g, ANY_ID)}`;
const bearerOps = API_OPERATIONS.filter((op) => op.auth === 'bearer');

describe('Cobertura de autorización de toda la API (e2e)', () => {
  let t: TestApp;

  const call = (op: ApiOperation, headers: Record<string, string> = {}) =>
    t.app.inject({ method: op.method.toUpperCase() as 'GET', url: urlOf(op), headers });

  beforeEach(async () => {
    t = await createTestApp();
  });

  afterEach(async () => {
    await t.close();
  });

  it('cada operación con sesión está clasificada: por rol, por dueño o solo lo propio', () => {
    const missing = bearerOps
      .map(keyOf)
      .filter((key) => !/^\w+ \/collections/.test(key))
      .filter((key) => !(key in ROLE_RESTRICTED) && !(key in OWNERSHIP));
    expect(missing).toEqual([]);
    const specs = new Set(Object.values(OWNERSHIP).filter((v) => v !== 'own-scope'));
    for (const spec of specs) {
      expect(existsSync(join(import.meta.dirname, spec)), spec).toBe(true);
    }
    // Lo que no existe en la API no se queda en las tablas.
    const known = new Set(API_OPERATIONS.map(keyOf));
    const stale = [...Object.keys(ROLE_RESTRICTED), ...Object.keys(OWNERSHIP)].filter(
      (key) => !known.has(key as Key),
    );
    expect(stale).toEqual([]);
  });

  it('toda ruta de moderación o administración está restringida por rol', () => {
    const unguarded = API_OPERATIONS.map(keyOf).filter(
      (key) => /^\w+ \/(moderation|admin)\//.test(key) && !(key in ROLE_RESTRICTED),
    );
    expect(unguarded).toEqual([]);
  });

  it('sin token, cada operación con sesión responde 401', async () => {
    const failing: string[] = [];
    for (const op of bearerOps) {
      const res = await call(op);
      if (res.statusCode !== 401) failing.push(`${keyOf(op)} -> ${String(res.statusCode)}`);
    }
    expect(failing).toEqual([]);
  });

  it('un token firmado con otra clave, sin firma o retocado responde 401', async () => {
    const foreign = new JoseAccessTokens({
      keys: await generateAccessTokenKeys(),
      issuer: testConfig.JWT_ISSUER,
      ttlSeconds: 900,
    });
    const forged = (await foreign.issue({ userId: ANY_ID, role: 'admin' }, new Date())).token;
    const real = (await signInAs(t, { id: ANY_ID, email: 'ada@example.com' })).authorization;
    const [header = '', , signature = ''] = real.slice('Bearer '.length).split('.');
    const payload = Buffer.from(
      JSON.stringify({ sub: ANY_ID, role: 'admin', exp: 9_999_999_999, iat: 1 }),
    ).toString('base64url');
    const unsigned = `${Buffer.from('{"alg":"none","typ":"at+jwt"}').toString('base64url')}.${payload}.`;
    const tampered = `${header}.${payload}.${signature}`;

    const failing: string[] = [];
    for (const token of [forged, unsigned, tampered]) {
      for (const op of bearerOps.filter((o) => o.method === 'get').slice(0, 25)) {
        const res = await call(op, { authorization: `Bearer ${token}` });
        if (res.statusCode !== 401) failing.push(`${keyOf(op)} -> ${String(res.statusCode)}`);
      }
    }
    expect(failing).toEqual([]);
  });

  it('las operaciones públicas no piden token', async () => {
    const failing: string[] = [];
    for (const op of API_OPERATIONS.filter((o) => o.auth === 'none')) {
      const res = await call(op);
      if (res.statusCode === 401) failing.push(keyOf(op));
    }
    expect(failing).toEqual([]);
  });

  it('las operaciones con rol responden 403 a una persona normal y abren con el rol', async () => {
    const user = await signInAs(t, { id: ANY_ID, email: 'ada@example.com' });
    const root = await signInAs(t, {
      id: '00000000-0000-7000-8000-0000000000f0',
      email: 'root@example.com',
      role: 'superadmin',
    });
    const admin = await signInAs(t, {
      id: '00000000-0000-7000-8000-0000000000fe',
      email: 'admin@example.com',
      role: 'admin',
    });
    const moderator = await signInAs(t, {
      id: '00000000-0000-7000-8000-0000000000fd',
      email: 'mod@example.com',
      role: 'moderator',
    });
    const failing: string[] = [];
    for (const op of API_OPERATIONS.filter((o) => keyOf(o) in ROLE_RESTRICTED)) {
      const roles = ROLE_RESTRICTED[keyOf(op)] ?? [];
      const asUser = await call(op, user);
      if (
        asUser.statusCode !== 403 ||
        problemDetailsSchema.parse(asUser.json()).code !== 'forbidden'
      ) {
        failing.push(`${keyOf(op)} como user -> ${String(asUser.statusCode)}`);
      }
      const asModerator = await call(op, moderator);
      const moderatorAllowed = asModerator.statusCode !== 403;
      if (moderatorAllowed !== roles.includes('moderator')) {
        failing.push(`${keyOf(op)} como moderator -> ${String(asModerator.statusCode)}`);
      }
      const asAdmin = await call(op, admin);
      if ((asAdmin.statusCode !== 403) !== roles.includes('admin')) {
        failing.push(`${keyOf(op)} como admin -> ${String(asAdmin.statusCode)}`);
      }
      // El súper administrador entra en todas.
      if ((await call(op, root)).statusCode === 403) {
        failing.push(`${keyOf(op)} como superadmin -> 403`);
      }
    }
    expect(failing).toEqual([]);
  });
});
