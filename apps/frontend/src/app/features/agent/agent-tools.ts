import { inject, Injectable, Injector, runInInjectionContext } from '@angular/core';
import { AgentDrafts } from '../../core/agent/agent-drafts';
import { AgentToolsSettings } from '../../core/agent/agent-tools-settings';
import { MODEL_CONTEXT, type AgentTool } from '../../core/agent/model-context';
import { fillTools } from './fill-tools';
import { readTools } from './read-tools';

/**
 * Registra las herramientas en el navegador mientras el interruptor esté encendido y las retira
 * al apagarlo o cerrar la sesión (ADR 088). Este trozo de la aplicación se carga solo entonces.
 */
@Injectable({ providedIn: 'root' })
export class AgentTools {
  private readonly modelContext = inject(MODEL_CONTEXT);
  private readonly settings = inject(AgentToolsSettings);
  private readonly drafts = inject(AgentDrafts);
  private readonly injector = inject(Injector);
  private registration: AbortController | null = null;

  /** Deja las herramientas como diga el interruptor ahora mismo. */
  sync(): void {
    if (this.settings.enabled()) this.register();
    else this.unregister();
  }

  tools(): AgentTool[] {
    return runInInjectionContext(this.injector, () => [...readTools(), ...fillTools()]);
  }

  private register(): void {
    const context = this.modelContext;
    if (this.registration || !context) return;
    this.registration = new AbortController();
    const { signal } = this.registration;
    for (const tool of this.tools()) {
      const guarded: AgentTool = {
        ...tool,
        // Por si el navegador conserva la referencia después de apagarlo.
        execute: (input) =>
          signal.aborted
            ? Promise.resolve(JSON.stringify({ error: 'disabled' }))
            : tool.execute(input),
      };
      try {
        // Según la versión devuelve una promesa o nada; un rechazo no debe romper la aplicación.
        void Promise.resolve(context.registerTool(guarded, { signal })).catch(() => undefined);
      } catch {
        // Una API distinta de la prevista: se sigue sin esa herramienta.
      }
    }
  }

  private unregister(): void {
    this.registration?.abort();
    this.registration = null;
    this.drafts.clear();
  }
}
