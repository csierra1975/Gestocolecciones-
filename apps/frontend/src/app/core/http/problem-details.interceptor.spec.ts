import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ApiError } from './api-error';
import { problemDetailsInterceptor, toApiError } from './problem-details.interceptor';

describe('problemDetailsInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('convierte un Problem Details en ApiError con su código', async () => {
    const request = firstValueFrom(http.get('/api/v1/collections/1'));
    backend.expectOne('/api/v1/collections/1').flush(
      {
        type: 'about:blank',
        title: 'Not Found',
        status: 404,
        code: 'not_found',
        correlationId: 'c-1',
      },
      { status: 404, statusText: 'Not Found' },
    );

    const error = await request.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, code: 'not_found', correlationId: 'c-1' });
    expect((error as ApiError).translationKey).toBe('errors.not_found');
  });

  it('lee el Problem Details también cuando la petición se hizo como texto', async () => {
    const request = firstValueFrom(
      http.post('/api/v1/auth/register', {}, { responseType: 'text' }),
    );
    backend.expectOne('/api/v1/auth/register').flush(
      JSON.stringify({
        type: 'about:blank',
        title: 'Too Many Requests',
        status: 429,
        code: 'too_many_requests',
      }),
      { status: 429, statusText: 'Too Many Requests' },
    );

    await expect(request).rejects.toMatchObject({ status: 429, code: 'too_many_requests' });
  });

  it('lee el Problem Details también en las descargas de ficheros (Blob)', async () => {
    const request = firstValueFrom(http.get('/api/v1/file', { responseType: 'blob' }));
    const body = { type: 'about:blank', title: 'Gone', status: 404, code: 'export_not_found' };
    backend
      .expectOne('/api/v1/file')
      .flush(new Blob([JSON.stringify(body)], { type: 'application/problem+json' }), {
        status: 404,
        statusText: 'Not Found',
      });

    await expect(request).rejects.toMatchObject({ status: 404, code: 'export_not_found' });
  });

  it('usa códigos genéricos si la respuesta no es Problem Details', async () => {
    const request = firstValueFrom(http.get('/x'));
    backend.expectOne('/x').flush('boom', { status: 502, statusText: 'Bad Gateway' });
    await expect(request).rejects.toMatchObject({ status: 502, code: 'internal_error' });
  });

  it('distingue errores de red y errores desconocidos', () => {
    expect(toApiError(new Error('x')).code).toBe('unexpected_error');
  });
});
