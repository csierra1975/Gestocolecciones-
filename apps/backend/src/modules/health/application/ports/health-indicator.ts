/**
 * Puerto de salida: comprueba una dependencia externa (base de datos, Redis...).
 * Debe resolver si la dependencia responde y rechazar en caso contrario.
 */
export interface HealthIndicator {
  readonly name: string;
  check(): Promise<void>;
}

export const HEALTH_INDICATORS = Symbol('HealthIndicators');
