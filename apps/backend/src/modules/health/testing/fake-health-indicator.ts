import type { HealthIndicator } from '../application/ports/health-indicator.js';

type Behaviour = 'up' | 'down' | 'hang';

/** Fake reutilizable del puerto HealthIndicator para tests de aplicación y e2e. */
export class FakeHealthIndicator implements HealthIndicator {
  constructor(
    readonly name: string,
    public behaviour: Behaviour = 'up',
  ) {}

  check(): Promise<void> {
    switch (this.behaviour) {
      case 'up':
        return Promise.resolve();
      case 'down':
        return Promise.reject(new Error(`${this.name} is down`));
      case 'hang':
        return new Promise<void>(() => undefined);
    }
  }
}
