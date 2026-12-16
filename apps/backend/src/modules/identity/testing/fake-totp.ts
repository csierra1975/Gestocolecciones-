import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { Totp } from '../application/ports/totp.js';

const STEP_MS = 30_000;

/**
 * TOTP de mentira y legible: el código de un paso son sus seis últimas cifras. Admite un
 * paso de desfase, como el real. `codeAt(now)` da el código vigente para usarlo en tests.
 * Con `clock`, la hora la marca ese reloj y no la del llamante (para los e2e).
 */
export class FakeTotp implements Totp {
  private counter = 0;

  constructor(private readonly clock?: Clock) {}

  generateSecret(): string {
    this.counter += 1;
    return `SECRET${this.counter}`;
  }

  provisioningUri(secret: string, accountName: string): string {
    return `otpauth://totp/Gestocolecciones:${accountName}?secret=${secret}`;
  }

  matchingStep(_secret: string, code: string, now: Date): number | null {
    const current = FakeTotp.stepAt(this.clock?.now() ?? now);
    for (const step of [current - 1, current, current + 1]) {
      if (FakeTotp.codeForStep(step) === code) {
        return step;
      }
    }
    return null;
  }

  static stepAt(now: Date): number {
    return Math.floor(now.getTime() / STEP_MS);
  }

  static codeForStep(step: number): string {
    return String(step % 1_000_000).padStart(6, '0');
  }

  static codeAt(now: Date, offsetSteps = 0): string {
    return FakeTotp.codeForStep(FakeTotp.stepAt(now) + offsetSteps);
  }
}
