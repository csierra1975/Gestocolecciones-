import {
  inject,
  provideAppInitializer,
  type EnvironmentProviders,
  type Provider,
  type Type,
} from '@angular/core';
import { SESSION_REFRESHER, type SessionRefresher } from './session-refresher';
import { SessionRenewal } from './session-renewal';

/**
 * Autenticación de la app: quién renueva la sesión y la restauración al arrancar. No bloquea
 * el arranque: los guards esperan a la misma renovación si la necesitan.
 */
export function provideAuth(
  refresher: Type<SessionRefresher>,
): (Provider | EnvironmentProviders)[] {
  return [
    { provide: SESSION_REFRESHER, useExisting: refresher },
    provideAppInitializer(() => {
      inject(SessionRenewal).restore().subscribe();
    }),
  ];
}
