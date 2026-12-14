import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';

/** Proveedores de una pantalla de auth con la API simulada y las traducciones reales. */
export const AUTH_PAGE_TESTING = {
  imports: [provideTestingI18n()],
  providers: [
    provideRouter([]),
    provideHttpClient(withInterceptors([problemDetailsInterceptor])),
    provideHttpClientTesting(),
    provideApiConfiguration('/api/v1'),
  ],
};

export function apiBackend(): HttpTestingController {
  return TestBed.inject(HttpTestingController);
}

export function spyNavigation() {
  return vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
}

/**
 * Respuesta de error de la API en formato Problem Details, como texto: así llega en las
 * operaciones sin cuerpo de respuesta, que el cliente generado pide con `responseType: 'text'`.
 */
export function problem(status: number, code: string, errors?: { path: string; code: string }[]) {
  return {
    body: JSON.stringify({
      type: 'about:blank',
      title: 'Error',
      status,
      code,
      ...(errors ? { errors } : {}),
    }),
    options: { status, statusText: 'Error' },
  };
}
