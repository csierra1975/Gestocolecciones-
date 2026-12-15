import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';

export const TEST_API = '/api/v1';

/** HTTP de pruebas con el interceptor de Problem Details, la URL de la API y el router. */
export function httpTestingProviders() {
  return [
    provideHttpClient(withInterceptors([problemDetailsInterceptor])),
    provideHttpClientTesting(),
    provideApiConfiguration(TEST_API),
    provideRouter([]),
  ];
}

export const testBackend = (): HttpTestingController => TestBed.inject(HttpTestingController);

/** Cuerpo de un Problem Details para responder errores en los tests. */
export const problemBody = (
  status: number,
  code: string,
  errors?: { path: string; code: string }[],
) => ({
  type: 'about:blank',
  title: code,
  status,
  code,
  ...(errors ? { errors } : {}),
});
