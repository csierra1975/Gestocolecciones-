import { InjectionToken } from '@angular/core';

/**
 * Único punto que conoce la API del navegador para agentes (WebMCP, ADR 088). El estándar es un
 * borrador y ya ha cambiado de nombre de sitio: si vuelve a cambiar, se toca solo este fichero.
 */
export interface AgentTool {
  readonly name: string;
  readonly description: string;
  /** JSON Schema de la entrada. */
  readonly inputSchema: Readonly<Record<string, unknown>>;
  readonly annotations: {
    readonly readOnlyHint: boolean;
    /** La respuesta lleva texto escrito por otras personas o por proveedores externos. */
    readonly untrustedContentHint: boolean;
  };
  execute(input: Readonly<Record<string, unknown>>): Promise<string>;
}

export interface ModelContextLike {
  registerTool(tool: AgentTool, options: { signal: AbortSignal }): unknown;
}

/** La API del navegador, o null si no la tiene: entonces la aplicación funciona igual. */
export const MODEL_CONTEXT = new InjectionToken<ModelContextLike | null>('MODEL_CONTEXT', {
  providedIn: 'root',
  factory: () => {
    const host = (value: unknown) =>
      (value as { modelContext?: ModelContextLike } | undefined)?.modelContext;
    // `navigator.modelContext` es la forma anterior a Chrome 150.
    return host(globalThis.document) ?? host(globalThis.navigator) ?? null;
  },
});
