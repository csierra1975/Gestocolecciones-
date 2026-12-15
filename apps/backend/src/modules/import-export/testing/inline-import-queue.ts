import type { ExportQueue } from '../application/ports/export-queue.js';
import type { ImportQueue } from '../application/ports/import-queue.js';

interface Handlers {
  identify(importId: string): Promise<void>;
  run(importId: string): Promise<void>;
  export?(exportId: string): Promise<void>;
}

/**
 * Cola sin Redis para los tests: ejecuta cada paso en el momento. Con `paused`, los guarda
 * y se ejecutan con `drain()` (para ver los estados intermedios).
 */
export class InlineImportQueue implements ImportQueue, ExportQueue {
  paused = false;
  readonly enqueued: string[] = [];
  private handlers: Handlers | null = null;
  private readonly waiting: (() => Promise<void>)[] = [];

  bind(handlers: Handlers): void {
    this.handlers = handlers;
  }

  identify(importId: string): Promise<void> {
    return this.add(`identify:${importId}`, () => this.handlersOrFail().identify(importId));
  }

  run(importId: string): Promise<void> {
    return this.add(`run:${importId}`, () => this.handlersOrFail().run(importId));
  }

  export(exportId: string): Promise<void> {
    return this.add(`export:${exportId}`, () => {
      const handler = this.handlersOrFail().export;
      if (!handler) throw new Error('InlineImportQueue sin RunExport (bind)');
      return handler(exportId);
    });
  }

  async drain(): Promise<void> {
    while (this.waiting.length > 0) await this.waiting.shift()?.();
  }

  private async add(name: string, task: () => Promise<void>): Promise<void> {
    this.enqueued.push(name);
    if (this.paused) this.waiting.push(task);
    else await task();
  }

  private handlersOrFail(): Handlers {
    if (!this.handlers) throw new Error('InlineImportQueue sin casos de uso (bind)');
    return this.handlers;
  }
}
