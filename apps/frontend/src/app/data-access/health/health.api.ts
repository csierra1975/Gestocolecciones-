import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { livenessSchema, type Liveness } from '@gestocolecciones/contracts';
import { map, type Observable } from 'rxjs';
import { API_BASE_URL } from '../../core/config/api.config';

/**
 * Acceso HTTP a la API de salud; valida la respuesta con el contrato compartido.
 * Se sustituirá por el cliente generado desde OpenAPI cuando el backend publique el contrato.
 */
@Injectable({ providedIn: 'root' })
export class HealthApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  liveness(): Observable<Liveness> {
    return this.http
      .get<unknown>(`${this.baseUrl}/health`)
      .pipe(map((body) => livenessSchema.parse(body)));
  }
}
