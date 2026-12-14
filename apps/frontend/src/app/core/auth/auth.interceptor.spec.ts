import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { SessionResponse } from '@gestocolecciones/contracts';
import { firstValueFrom, Subject } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { SESSION_REFRESHER } from './session-refresher';
import { aSession } from './session.testing';
import { SessionStore } from './session.store';

/** Renovador controlable: cada llamada espera a que el test resuelva o falle la renovación. */
class ControlledRefresher {
  calls = 0;
  private pending = new Subject<SessionResponse>();

  refresh() {
    this.calls += 1;
    this.pending = new Subject<SessionResponse>();
    return this.pending.asObservable();
  }

  succeed(session: SessionResponse): void {
    this.pending.next(session);
    this.pending.complete();
  }

  fail(): void {
    this.pending.error(new Error('refresh failed'));
  }
}

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let session: InstanceType<typeof SessionStore>;
  let refresher: ControlledRefresher;

  beforeEach(() => {
    refresher = new ControlledRefresher();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: SESSION_REFRESHER, useValue: refresher },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionStore);
    session.start(aSession({ accessToken: 'old-token' }));
  });

  afterEach(() => backend.verify());

  it('añade el token de acceso a las peticiones de la API', () => {
    http.get('/api/v1/me').subscribe();

    const request = backend.expectOne('/api/v1/me');
    expect(request.request.headers.get('Authorization')).toBe('Bearer old-token');
    request.flush({});
  });

  it('no envía el token a las rutas de autenticación ni fuera de la API', () => {
    http.post('/api/v1/auth/refresh', null).subscribe();
    http.get('/i18n/es.json').subscribe();

    expect(backend.expectOne('/api/v1/auth/refresh').request.headers.has('Authorization')).toBe(
      false,
    );
    expect(backend.expectOne('/i18n/es.json').request.headers.has('Authorization')).toBe(false);
  });

  it('ante varios 401 a la vez renueva una sola vez y repite cada petición con el token nuevo', async () => {
    const first = firstValueFrom(http.get<{ n: number }>('/api/v1/me'));
    const second = firstValueFrom(http.get<{ n: number }>('/api/v1/collections'));

    backend.expectOne('/api/v1/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    backend
      .expectOne('/api/v1/collections')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(refresher.calls).toBe(1);

    refresher.succeed(aSession({ accessToken: 'new-token' }));

    const retries = backend.match((req) => req.headers.get('Authorization') === 'Bearer new-token');
    expect(retries.map((req) => req.request.url).sort()).toEqual([
      '/api/v1/collections',
      '/api/v1/me',
    ]);
    retries.forEach((req, n) => req.flush({ n }));

    await expect(first).resolves.toBeDefined();
    await expect(second).resolves.toBeDefined();
    expect(session.accessToken()).toBe('new-token');
  });

  it('si la renovación falla, cierra la sesión y devuelve el 401 original', async () => {
    const result = firstValueFrom(http.get('/api/v1/me'));
    backend.expectOne('/api/v1/me').flush(null, { status: 401, statusText: 'Unauthorized' });

    refresher.fail();

    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(session.status()).toBe('anonymous');
    expect(session.accessToken()).toBeNull();
  });

  it('no renueva ante otros errores', async () => {
    const result = firstValueFrom(http.get('/api/v1/me'));
    backend.expectOne('/api/v1/me').flush(null, { status: 403, statusText: 'Forbidden' });

    await expect(result).rejects.toMatchObject({ status: 403 });
    expect(refresher.calls).toBe(0);
  });
});
