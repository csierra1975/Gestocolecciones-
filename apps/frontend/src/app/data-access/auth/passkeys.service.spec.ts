import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SessionStore } from '../../core/auth/session.store';
import { aSession } from '../../core/auth/session.testing';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { PasskeysService } from './passkeys.service';

const API = '/api/v1';
const CORRECT_HORSE = 'caballo correcto pila grapa';
const buffer = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer;
const b64 = (text: string): string => btoa(text).replace(/=+$/, '');

/** El autenticador del navegador, que jsdom no trae: la librería WebAuthn es la real. */
const authenticator = { create: vi.fn(), get: vi.fn() };
const browserCredential = (response: object) => ({
  id: b64('cred'),
  rawId: buffer('cred'),
  type: 'public-key',
  authenticatorAttachment: 'platform',
  getClientExtensionResults: () => ({}),
  response,
});
const sent = (response: object) => ({
  id: b64('cred'),
  rawId: b64('cred'),
  type: 'public-key',
  clientExtensionResults: {},
  authenticatorAttachment: 'platform',
  response,
});
const creationOptions = {
  challenge: b64('reto'),
  rp: { name: 'Gesto', id: 'localhost' },
  user: { id: b64('u'), name: 'ada', displayName: 'Ada' },
  pubKeyCredParams: [],
};

describe('PasskeysService', () => {
  let http: HttpTestingController;
  let service: PasskeysService;

  beforeEach(() => {
    authenticator.create.mockReset();
    authenticator.get.mockReset();
    vi.stubGlobal('PublicKeyCredential', vi.fn());
    Object.defineProperty(navigator, 'credentials', { value: authenticator, configurable: true });
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration(API)],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(PasskeysService);
  });

  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
  });

  const respond = async (path: string, body: object | null) => {
    const request = await vi.waitFor(() => http.expectOne(`${API}${path}`));
    request.flush(body);
    return request.request;
  };

  it('dice si el navegador admite passkeys', () => {
    expect(service.supported()).toBe(true);
  });

  it('entra con la passkey del dispositivo y abre la sesión', async () => {
    authenticator.get.mockResolvedValue(
      browserCredential({
        clientDataJSON: buffer('c'),
        authenticatorData: buffer('a'),
        signature: buffer('s'),
        userHandle: buffer('u'),
      }),
    );
    const session = aSession();
    const result = service.logIn();
    await respond('/auth/passkey/options', {
      challengeId: 'reto',
      options: { challenge: b64('reto') },
    });
    const verify = await respond('/auth/passkey/verify', session);
    await result;

    expect(verify.body).toEqual({
      challengeId: 'reto',
      credential: sent({
        clientDataJSON: b64('c'),
        authenticatorData: b64('a'),
        signature: b64('s'),
        userHandle: b64('u'),
      }),
    });
    expect(TestBed.inject(SessionStore).user()).toEqual(session.user);
  });

  it('añade una passkey con la contraseña y el segundo factor', async () => {
    authenticator.create.mockResolvedValue(
      browserCredential({
        clientDataJSON: buffer('c'),
        attestationObject: buffer('o'),
        getTransports: () => ['internal'],
      }),
    );
    const result = service.add(CORRECT_HORSE, 'Portátil', '123456');
    const options = await respond('/me/passkeys/registration/options', {
      challengeId: 'reto',
      options: creationOptions,
    });
    const verify = await respond('/me/passkeys/registration/verify', { id: 'p1' });

    await expect(result).resolves.toEqual({ id: 'p1' });
    expect(options.body).toEqual({ password: CORRECT_HORSE, code: '123456' });
    expect(verify.body).toEqual({
      challengeId: 'reto',
      name: 'Portátil',
      credential: sent({
        clientDataJSON: b64('c'),
        attestationObject: b64('o'),
        transports: ['internal'],
      }),
    });
  });

  it('si la persona cancela en el navegador, falla con un código estable', async () => {
    authenticator.create.mockRejectedValue(new Error('NotAllowedError'));
    const result = service.add(CORRECT_HORSE, 'Portátil');
    const failure = expect(result).rejects.toMatchObject({ code: 'passkey_cancelled' });
    await respond('/me/passkeys/registration/options', {
      challengeId: 'reto',
      options: creationOptions,
    });
    await failure;
  });

  it('lista y borra las passkeys', async () => {
    const list = service.list();
    await respond('/me/passkeys', { items: [{ id: 'p1' }] });
    await expect(list).resolves.toEqual([{ id: 'p1' }]);

    const removed = service.remove('p1');
    const request = await respond('/me/passkeys/p1', null);
    expect(request.method).toBe('DELETE');
    await removed;
  });
});
