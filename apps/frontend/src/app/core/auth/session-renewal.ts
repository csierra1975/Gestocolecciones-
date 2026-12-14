import { inject, Injectable } from '@angular/core';
import { catchError, finalize, map, of, shareReplay, type Observable } from 'rxjs';
import { hasSessionCookie, SESSION_REFRESHER } from './session-refresher';
import { SessionStore } from './session.store';

/**
 * Renueva la sesión una sola vez aunque la pidan varias peticiones a la vez: todas esperan
 * a la misma renovación. Devuelve el token nuevo, o null si no se pudo (sesión cerrada).
 */
@Injectable({ providedIn: 'root' })
export class SessionRenewal {
  private readonly refresher = inject(SESSION_REFRESHER);
  private readonly session = inject(SessionStore);
  private inFlight: Observable<string | null> | null = null;

  renew(): Observable<string | null> {
    this.inFlight ??= this.refresher.refresh().pipe(
      map((response) => {
        this.session.start(response);
        return response.accessToken;
      }),
      catchError(() => {
        this.session.clear();
        return of(null);
      }),
      finalize(() => {
        this.inFlight = null;
      }),
      shareReplay(1),
    );
    return this.inFlight;
  }

  /**
   * Al arrancar: si el navegador tiene la cookie de sesión, la renueva en silencio; si no,
   * queda como anónima sin hacer ninguna petición.
   */
  restore(cookies?: string): Observable<string | null> {
    if (this.session.status() !== 'unknown') {
      return of(this.session.accessToken());
    }
    if (!hasSessionCookie(cookies)) {
      this.session.clear();
      return of(null);
    }
    return this.renew();
  }
}
