import { Argon2PasswordHasher } from './argon2-password-hasher.js';

describe('Argon2PasswordHasher', () => {
  const hasher = new Argon2PasswordHasher();

  it('genera hashes Argon2id con los parámetros de OWASP y sal aleatoria', async () => {
    const a = await hasher.hash('caballo correcto pila grapa');
    const b = await hasher.hash('caballo correcto pila grapa');

    expect(a).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(a).not.toBe(b);
  });

  it('verifica la contraseña correcta y rechaza la incorrecta', async () => {
    const hash = await hasher.hash('caballo correcto pila grapa');
    expect(await hasher.verify(hash, 'caballo correcto pila grapa')).toBe(true);
    expect(await hasher.verify(hash, 'otra contraseña cualquiera')).toBe(false);
  });

  it('devuelve false con un hash mal formado en vez de lanzar', async () => {
    expect(await hasher.verify('no-es-un-hash', 'lo que sea')).toBe(false);
  });
});
