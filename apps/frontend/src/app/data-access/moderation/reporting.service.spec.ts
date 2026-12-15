import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiError } from '../../core/http/api-error';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { Reporting, reportErrorKey } from './reporting.service';

const API = '/api/v1';

describe('Reporting', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
        provideApiConfiguration(API),
      ],
    });
    return { reporting: TestBed.inject(Reporting), http: TestBed.inject(HttpTestingController) };
  }

  it('devuelve null si la denuncia se envía', async () => {
    const { reporting, http } = setup();
    const result = reporting.report('user', 'bob', 'spam', null);
    const req = http.expectOne(`${API}/reports`);
    expect(req.request.body).toEqual({
      kind: 'user',
      target: 'bob',
      reason: 'spam',
      details: null,
    });
    req.flush({ id: '01940000-0000-7000-8000-0000000a0001' });
    expect(await result).toBeNull();
  });

  it('devuelve la clave del motivo si el servidor la rechaza', async () => {
    const { reporting, http } = setup();
    const result = reporting.report('user', 'bob', 'spam', null);
    http
      .expectOne(`${API}/reports`)
      .flush(
        { type: 'about:blank', title: 'x', status: 409, code: 'already_reported', instance: '/x' },
        { status: 409, statusText: 'x' },
      );
    expect(await result).toBe('moderation.errors.already_reported');
  });

  it('traduce lo desconocido a la clave genérica', () => {
    expect(reportErrorKey(new Error('x'))).toBe('errors.unexpected_error');
    expect(reportErrorKey(new ApiError(500, 'internal_error'))).toBe('errors.unexpected_error');
  });
});
