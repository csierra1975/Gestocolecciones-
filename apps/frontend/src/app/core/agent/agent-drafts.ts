import { Injectable, signal } from '@angular/core';

/** Ficha de catálogo elegida por el agente, con lo que el formulario necesita para enlazarla. */
export interface DraftWork {
  readonly provider: string;
  readonly externalId: string;
  readonly title: string;
  readonly sourceUrl: string;
}

/**
 * Lo que un agente propone escribir en un formulario de alta. Solo datos que puede saber: nunca
 * precios, notas ni datos de la copia.
 */
export type AgentDraft =
  | {
      readonly form: 'collection';
      readonly typeId?: string;
      readonly name?: string;
      readonly currency?: string;
      readonly description?: string;
    }
  | {
      readonly form: 'item';
      readonly collectionId: string;
      readonly title?: string;
      readonly kind?: string;
      readonly platformId?: string;
      readonly work?: DraftWork;
    }
  | { readonly form: 'wish'; readonly title: string };

/** Qué campos se han rellenado y cuáles no se han podido. */
export interface DraftResult {
  readonly filled: readonly string[];
  readonly rejected: readonly string[];
}

export interface PendingDraft {
  readonly draft: AgentDraft;
  /** La pantalla contesta cuando ha rellenado; el formulario nunca se envía solo. */
  done(result: DraftResult): void;
}

export const DRAFT_TIMEOUT_MS = 15_000;

/** Puente entre las herramientas para agentes y las pantallas con formulario (ADR 088). */
@Injectable({ providedIn: 'root' })
export class AgentDrafts {
  private readonly current = signal<PendingDraft | null>(null);
  readonly pending = this.current.asReadonly();

  /** Deja el borrador para la pantalla; null si ninguna lo recoge a tiempo o llega otro. */
  offer(draft: AgentDraft): Promise<DraftResult | null> {
    this.current()?.done({ filled: [], rejected: [] });
    return new Promise((resolve) => {
      const pending: PendingDraft = {
        draft,
        done: (result) => {
          clearTimeout(timer);
          this.release(pending);
          resolve(result);
        },
      };
      const timer = setTimeout(() => {
        this.release(pending);
        resolve(null);
      }, DRAFT_TIMEOUT_MS);
      this.current.set(pending);
    });
  }

  /** Descarta lo pendiente (al apagar las herramientas o cerrar la sesión). */
  clear(): void {
    this.current()?.done({ filled: [], rejected: [] });
  }

  private release(pending: PendingDraft): void {
    if (this.current() === pending) this.current.set(null);
  }
}
