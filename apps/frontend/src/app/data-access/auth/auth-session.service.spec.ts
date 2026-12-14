import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../../core/auth/session.store';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { AuthSessionService } from './auth-session.service';

const SESSION = {
  accessToken: 'access-1',
  expiresAt: '2026-12-14T10:15:00.000Z',
  tokenType: 'Bearer' as const,
  user: {
    id: 'u-1',
    email: 'ada@example.com',
    emailVerified: true,
    locale: 'es' as const,
    role: 'user' as const,
  },
};

describe('AuthSessionService', () => {
  let http: HttpTestingController;
  let service: AuthSessionService;
  let session: InstanceType<typeof SessionStore>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration('/api/v1'),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(AuthSessionService);
    session = TestBed.inject(SessionStore);
  });

  afterEach(() => http.verify());

  it('al iniciar sesión guarda el token en memoria y el usuario', async () => {
    const done = firstValueFrom(
      service.logIn({ email: 'ada@example.com', password: 'x'.repeat(12) }),
    );
    http.expectOne({ method: 'POST', url: '/api/v1/auth/login' }).flush(SESSION);
    await done;

    expect(session.isAuthenticated()).toBe(true);
    expect(session.accessToken()).toBe('access-1');
    expect(session.email()).toBe('ada@example.com');
  });

  it('al cerrar sesión limpia el estado aunque el servidor falle', async () => {
    session.start(SESSION);
    const done = firstValueFrom(service.logOut());
    http
      .expectOne({ method: 'POST', url: '/api/v1/auth/logout' })
      .flush(null, { status: 500, statusText: 'Error' });
    await done;

    expect(session.status()).toBe('anonymous');
    expect(session.accessToken()).toBeNull();
  });
});
