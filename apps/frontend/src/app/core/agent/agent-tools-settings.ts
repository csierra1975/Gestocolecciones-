import { computed, inject, Injectable, signal } from '@angular/core';
import { SessionStore } from '../auth/session.store';
import { MODEL_CONTEXT } from './model-context';

const storageKey = (userId: string): string => `gc.agentTools.${userId}`;

/**
 * Interruptor de las herramientas para agentes: apagado por defecto y propio de cada persona en
 * cada navegador, porque el agente vive en el navegador y no en la cuenta.
 */
@Injectable({ providedIn: 'root' })
export class AgentToolsSettings {
  private readonly session = inject(SessionStore);
  private readonly changes = signal(0);

  /** Si este navegador ofrece la API. */
  readonly supported = inject(MODEL_CONTEXT) !== null;

  readonly enabled = computed(() => {
    this.changes();
    const userId = this.session.user()?.id;
    return this.session.isAuthenticated() && userId !== undefined && read(userId);
  });

  setEnabled(enabled: boolean): void {
    const userId = this.session.user()?.id;
    if (userId === undefined) return;
    try {
      if (enabled) localStorage.setItem(storageKey(userId), '1');
      else localStorage.removeItem(storageKey(userId));
    } catch {
      // Sin almacenamiento (modo privado estricto) se queda apagado.
    }
    this.changes.update((n) => n + 1);
  }
}

function read(userId: string): boolean {
  try {
    return localStorage.getItem(storageKey(userId)) === '1';
  } catch {
    return false;
  }
}
