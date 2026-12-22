import type { AgentTool } from '../../core/agent/model-context';
import { ApiError } from '../../core/http/api-error';
import { InvalidInput } from './tool-input';

export interface ToolDefinition {
  readonly name: string;
  /** Para el modelo, no para la persona: en inglés y sin claves de traducción. */
  readonly description: string;
  readonly inputSchema: AgentTool['inputSchema'];
  readonly annotations?: AgentTool['annotations'];
  readonly run: (input: Readonly<Record<string, unknown>>) => Promise<object>;
}

export const readOnly = { readOnlyHint: true, untrustedContentHint: false } as const;

const writes = { readOnlyHint: false, untrustedContentHint: false } as const;

/** Contesta siempre con JSON; de un fallo solo sale su código, nunca el mensaje ni los datos. */
export function defineTool({ run, annotations = writes, ...tool }: ToolDefinition): AgentTool {
  return {
    ...tool,
    annotations,
    execute: async (input) => {
      try {
        return JSON.stringify(await run(input));
      } catch (error) {
        return JSON.stringify(errorOf(error));
      }
    },
  };
}

function errorOf(error: unknown): object {
  if (error instanceof InvalidInput) return { error: 'invalid_input', field: error.field };
  if (error instanceof ApiError) return { error: error.code };
  return { error: 'unexpected_error' };
}
