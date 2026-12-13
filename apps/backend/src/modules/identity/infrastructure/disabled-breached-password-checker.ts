import type { BreachedPasswordChecker } from '../application/ports/breached-password-checker.js';

/** Se usa cuando HIBP_ENABLED=false (entornos sin salida a Internet). */
export class DisabledBreachedPasswordChecker implements BreachedPasswordChecker {
  isBreached(): Promise<boolean> {
    return Promise.resolve(false);
  }
}
