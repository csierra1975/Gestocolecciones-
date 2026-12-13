import { InjectionToken } from '@angular/core';
import { API_PREFIX } from '@gestocolecciones/contracts';

/** URL base de la API. En desarrollo, el proxy de `ng serve` la redirige al backend. */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => API_PREFIX,
});
