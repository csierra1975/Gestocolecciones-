import { Inject, Logger, Module, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../shared-kernel/application/ports/domain-event-publisher.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import { runJob } from '../../shared-kernel/infrastructure/telemetry/telemetry.js';
import { CollectionsModule, FindTradableItem } from '../collections/index.js';
import { FindProfiles, ProfilesModule } from '../profiles/index.js';
import {
  LendItem,
  ListLoans,
  RemindOverdueLoans,
  ReturnLoan,
} from './application/loan-use-cases.js';
import {
  DIRECTORY,
  INVENTORY,
  type Directory,
  type Inventory,
} from './application/ports/inventory.js';
import { LOAN_REPOSITORY, type LoanRepository } from './application/ports/loan-repository.js';
import { DrizzleLoanRepository } from './infrastructure/persistence/drizzle-loan-repository.js';
import { CollectionsInventory, ProfilesDirectory } from './infrastructure/loans-adapters.js';
import { LoansController } from './interface/loans.controller.js';

const logger = new Logger('Loans');
const MINUTE_MS = 60_000;

/** Préstamos de ítems, con un aviso cuando vencen sin devolverse (ADR 050). */
@Module({
  imports: [CollectionsModule, ProfilesModule],
  controllers: [LoansController],
  providers: [
    {
      provide: LOAN_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleLoanRepository(db),
    },
    {
      provide: INVENTORY,
      inject: [FindTradableItem],
      useFactory: (find: FindTradableItem) => new CollectionsInventory(find),
    },
    {
      provide: DIRECTORY,
      inject: [FindProfiles],
      useFactory: (find: FindProfiles) => new ProfilesDirectory(find),
    },
    {
      provide: LendItem,
      inject: [LOAN_REPOSITORY, INVENTORY, ID_GENERATOR, CLOCK],
      useFactory: (loans: LoanRepository, inventory: Inventory, ids: IdGenerator, clock: Clock) =>
        new LendItem(loans, inventory, ids, clock),
    },
    {
      provide: ListLoans,
      inject: [LOAN_REPOSITORY, CLOCK],
      useFactory: (loans: LoanRepository, clock: Clock) => new ListLoans(loans, clock),
    },
    {
      provide: ReturnLoan,
      inject: [LOAN_REPOSITORY, CLOCK],
      useFactory: (loans: LoanRepository, clock: Clock) => new ReturnLoan(loans, clock),
    },
    {
      provide: RemindOverdueLoans,
      inject: [LOAN_REPOSITORY, DIRECTORY, DOMAIN_EVENT_PUBLISHER, CLOCK],
      useFactory: (
        loans: LoanRepository,
        directory: Directory,
        events: DomainEventPublisher,
        clock: Clock,
      ) => new RemindOverdueLoans(loans, directory, events, clock),
    },
  ],
  exports: [RemindOverdueLoans],
})
export class LoansModule implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(RemindOverdueLoans) private readonly remind: RemindOverdueLoans,
  ) {}

  /** Pasada periódica (si está activada): una a la vez, y un fallo nunca tumba el servidor. */
  onModuleInit(): void {
    if (!this.config.LOANS_REMINDER_ENABLED) return;
    this.timer = setInterval(
      () => void this.pass(),
      this.config.LOANS_REMINDER_INTERVAL_MINUTES * MINUTE_MS,
    );
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async pass(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const reminded = await runJob('loan-reminders', () => this.remind.execute());
      if (reminded > 0) logger.log(`Préstamos vencidos avisados: ${String(reminded)}`);
    } catch (error) {
      logger.error({ err: error }, 'Fallo al avisar de los préstamos vencidos');
    } finally {
      this.running = false;
    }
  }
}
