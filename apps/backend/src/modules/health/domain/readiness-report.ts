export type ComponentStatus = 'up' | 'down';

export interface ComponentHealth {
  readonly name: string;
  readonly status: ComponentStatus;
  readonly latencyMs: number;
}

/**
 * Informe de disponibilidad. Regla de negocio: el servicio está listo solo si
 * todas sus dependencias responden; sin dependencias registradas, también lo está.
 */
export class ReadinessReport {
  private constructor(
    readonly checkedAt: Date,
    readonly components: readonly ComponentHealth[],
  ) {}

  static create(checkedAt: Date, components: readonly ComponentHealth[]): ReadinessReport {
    return new ReadinessReport(checkedAt, [...components]);
  }

  get status(): ComponentStatus {
    return this.components.every((component) => component.status === 'up') ? 'up' : 'down';
  }

  get isReady(): boolean {
    return this.status === 'up';
  }
}
