import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { OAuthService } from './oauth.service';

const API = '/api/v1';
const AUTHORIZATION = 'https://provider.example/authorize?state=1';

describe('OAuthService', () => {
  let http: HttpTestingController;
  let service: OAuthService;
  const assign = vi.fn();

  beforeEach(() => {
    assign.mockReset();
    // jsdom no deja sustituir location.assign: se envuelve el documento que usa el servicio.
    const fakeDocument = new Proxy(document, {
      get: (target, key) => {
        if (key === 'defaultView') return { location: { assign } };
        const value: unknown = Reflect.get(target, key);
        return typeof value === 'function' ? (value.bind(target) as unknown) : value;
      },
    });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(API),
        { provide: DOCUMENT, useValue: fakeDocument },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(OAuthService);
  });

  afterEach(() => http.verify());

  it('lista los proveedores del despliegue y las cuentas vinculadas', async () => {
    const providers = service.providers();
    http.expectOne(`${API}/auth/oauth/providers`).flush({ providers: ['google'] });
    await expect(providers).resolves.toEqual(['google']);

    const identities = service.identities();
    http.expectOne(`${API}/me/oauth`).flush({ items: [] });
    await expect(identities).resolves.toEqual([]);
  });

  it('para entrar, sale hacia la URL que da la API', async () => {
    const started = service.startLogin('google', 'es');
    const request = http.expectOne(`${API}/auth/oauth/google/start`);
    expect(request.request.body).toEqual({ locale: 'es' });
    request.flush({ authorizationUrl: AUTHORIZATION });
    await started;
    expect(assign).toHaveBeenCalledWith(AUTHORIZATION);
  });

  it.each([
    [undefined, { password: 'secreto' }],
    ['123456', { password: 'secreto', code: '123456' }],
  ])('para vincular manda la contraseña y el código si lo hay (%s)', async (code, body) => {
    const started = service.startLink('google', 'secreto', code);
    const request = http.expectOne(`${API}/me/oauth/google/link`);
    expect(request.request.body).toEqual(body);
    request.flush({ authorizationUrl: AUTHORIZATION });
    await started;
    expect(assign).toHaveBeenCalledWith(AUTHORIZATION);
  });

  it('desvincula el proveedor', async () => {
    const done = service.unlink('google');
    const request = http.expectOne(`${API}/me/oauth/google`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await done;
  });
});
