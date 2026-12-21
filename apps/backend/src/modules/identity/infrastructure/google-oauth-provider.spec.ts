import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';
import { codeChallenge, GOOGLE_TOKEN_URL, GoogleOAuthProvider } from './google-oauth-provider.js';

const CLIENT_ID = 'cliente.apps.googleusercontent.com';
// Valor de prueba, no una credencial real.
const CLIENT_KEY = ['clave', 'de', 'prueba'].join('-');
const REDIRECT = 'https://colecciones.example.com/api/v1/auth/oauth/google/callback';
const exchange = {
  code: 'code-1',
  codeVerifier: 'verificador',
  redirectUri: REDIRECT,
  nonce: 'n-1',
};

describe('GoogleOAuthProvider', () => {
  let privateKey: CryptoKey;
  let jwk: JWK;

  beforeAll(async () => {
    const pair = await generateKeyPair('RS256');
    privateKey = pair.privateKey;
    jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' };
  });

  function idToken(
    claims: Record<string, unknown>,
    overrides: { aud?: string; iss?: string } = {},
  ) {
    return new SignJWT({ nonce: 'n-1', email: 'ada@gmail.com', email_verified: true, ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject('g-ada')
      .setIssuer(overrides.iss ?? 'https://accounts.google.com')
      .setAudience(overrides.aud ?? CLIENT_ID)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
  }

  function provider(respond: (body: URLSearchParams) => Response) {
    const requests: { url: string; body: URLSearchParams }[] = [];
    const fetchFake = (input: string, init?: { body?: URLSearchParams }) => {
      const body = init?.body ?? new URLSearchParams();
      requests.push({ url: input, body });
      return Promise.resolve(respond(body));
    };
    return {
      requests,
      google: new GoogleOAuthProvider({
        clientId: CLIENT_ID,
        clientSecret: CLIENT_KEY,
        fetch: fetchFake as unknown as typeof fetch,
        keys: createLocalJWKSet({ keys: [jwk] }),
      }),
    };
  }

  const tokenResponse = (token: string) => Response.json({ id_token: token });

  it('la URL de autorización pide código con PKCE S256, state y nonce', () => {
    const { google } = provider(() => new Response(null, { status: 500 }));

    const url = new URL(
      google.authorizationUrl({
        state: 's-1',
        nonce: 'n-1',
        codeVerifier: 'verificador',
        redirectUri: REDIRECT,
      }),
    );

    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT,
      response_type: 'code',
      scope: 'openid email',
      state: 's-1',
      nonce: 'n-1',
      code_challenge: codeChallenge('verificador'),
      code_challenge_method: 'S256',
    });
  });

  it('calcula el code_challenge del RFC 7636', () => {
    expect(codeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });

  it('canjea el código y devuelve la persona del ID token verificado', async () => {
    const token = await idToken({});
    const { google, requests } = provider(() => tokenResponse(token));

    expect(await google.exchangeCode(exchange)).toEqual({
      subject: 'g-ada',
      email: 'ada@gmail.com',
      emailVerified: true,
    });
    expect(requests[0]?.url).toBe(GOOGLE_TOKEN_URL);
    expect(Object.fromEntries(requests[0]?.body ?? [])).toMatchObject({
      grant_type: 'authorization_code',
      code: 'code-1',
      code_verifier: 'verificador',
      redirect_uri: REDIRECT,
      client_id: CLIENT_ID,
    });
  });

  it('rechaza un ID token con otro nonce, otra audiencia, otro emisor o mal firmado', async () => {
    const other = await generateKeyPair('RS256');
    const forged = await new SignJWT({ nonce: 'n-1' })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject('g-ada')
      .setIssuer('https://accounts.google.com')
      .setAudience(CLIENT_ID)
      .setExpirationTime('5m')
      .sign(other.privateKey);
    const tokens = [
      await idToken({ nonce: 'otro' }),
      await idToken({}, { aud: 'otra-app' }),
      await idToken({}, { iss: 'https://evil.example.com' }),
      forged,
    ];

    for (const token of tokens) {
      const { google } = provider(() => tokenResponse(token));
      expect(await google.exchangeCode(exchange)).toBeNull();
    }
  });

  it('un email sin verificar llega como tal', async () => {
    const token = await idToken({ email_verified: false });
    const { google } = provider(() => tokenResponse(token));

    expect((await google.exchangeCode(exchange))?.emailVerified).toBe(false);
  });

  it('un código rechazado da null; un fallo de Google lanza', async () => {
    const rejected = provider(() => Response.json({ error: 'invalid_grant' }, { status: 400 }));
    expect(await rejected.google.exchangeCode(exchange)).toBeNull();

    const down = provider(() => new Response(null, { status: 503 }));
    await expect(down.google.exchangeCode(exchange)).rejects.toThrow(/503/);

    const garbage = provider(() => Response.json({ nada: true }));
    expect(await garbage.google.exchangeCode(exchange)).toBeNull();
  });
});
