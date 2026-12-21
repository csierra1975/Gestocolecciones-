import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { ConflictError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { ItemRepository } from './ports/item-repository.js';

interface ReservationCommand {
  readonly agreementId: string;
  readonly itemIds: readonly string[];
}

/**
 * Reserva para un acuerdo los ítems de una persona (ADR 072): todos o ninguno. Cada reserva es
 * una escritura condicionada (en propiedad, de esa persona y libre), así que de dos acuerdos que
 * piden el mismo ítem a la vez solo gana uno. Si alguno falla, se liberan los ya reservados.
 */
export class ReserveItems {
  constructor(
    private readonly items: ItemRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: ReservationCommand & { readonly ownerId: string },
  ): Promise<Result<void, ConflictError>> {
    const now = this.clock.now();
    const reserved: string[] = [];
    for (const itemId of command.itemIds) {
      if (!(await this.items.reserve(itemId, command.ownerId, command.agreementId, now))) {
        for (const done of reserved) await this.items.release(done, command.agreementId, now);
        return err(new ConflictError('item_unavailable'));
      }
      reserved.push(itemId);
    }
    return ok(undefined);
  }
}

/** Libera los ítems que reservaba un acuerdo que no sigue adelante. Es idempotente. */
export class ReleaseReservedItems {
  constructor(
    private readonly items: ItemRepository,
    private readonly clock: Clock,
  ) {}

  async execute(command: ReservationCommand): Promise<void> {
    const now = this.clock.now();
    for (const itemId of command.itemIds) {
      await this.items.release(itemId, command.agreementId, now);
    }
  }
}

/**
 * Entrega los ítems de un acuerdo cumplido: pasan a vendidos y quedan libres. Solo los que
 * seguían reservados por ese acuerdo; es idempotente.
 */
export class HandOverReservedItems {
  constructor(
    private readonly items: ItemRepository,
    private readonly clock: Clock,
  ) {}

  async execute(command: ReservationCommand): Promise<void> {
    const now = this.clock.now();
    for (const itemId of command.itemIds) {
      await this.items.handOver(itemId, command.agreementId, now);
    }
  }
}
