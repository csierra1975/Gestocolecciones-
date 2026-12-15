import type { OutboxScheduler } from '../application/ports/outbox-scheduler.js';

/**
 * Procesa el outbox al momento (en el siguiente turno del bucle de eventos) y, además, cada
 * cierto tiempo, para recoger lo que falló o lo que otra réplica dejó pendiente.
 */
export class TimerOutboxScheduler implements OutboxScheduler {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private again = false;

  constructor(
    private readonly run: () => Promise<unknown>,
    private readonly onError: (error: unknown) => void,
    private readonly intervalMs = 15_000,
  ) {}

  start(): void {
    this.timer ??= setInterval(() => this.kick(), this.intervalMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  kick(): void {
    setImmediate(() => void this.pump());
  }

  private pending(): boolean {
    return this.again;
  }

  /** Una sola pasada a la vez; si llegan avisos mientras corre, repite al terminar. */
  private async pump(): Promise<void> {
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    try {
      do {
        this.again = false;
        await this.run();
      } while (this.pending());
    } catch (error) {
      this.onError(error);
    } finally {
      this.running = false;
    }
  }
}
