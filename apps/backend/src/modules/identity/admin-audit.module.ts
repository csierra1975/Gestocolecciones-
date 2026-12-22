import { Global, Module } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { ADMIN_AUDIT } from '../../shared-kernel/application/ports/admin-audit.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import {
  ADMIN_ACTION_REPOSITORY,
  type AdminActionRepository,
} from './application/ports/admin-action-repository.js';
import { RecordAdminAction } from './application/record-admin-action.use-case.js';
import { DrizzleAdminActionRepository } from './infrastructure/persistence/drizzle-admin-action-repository.js';

/** El diario de administración, global: news y challenges anotan en él por `ADMIN_AUDIT`. */
@Global()
@Module({
  providers: [
    {
      provide: ADMIN_ACTION_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleAdminActionRepository(db),
    },
    {
      provide: ADMIN_AUDIT,
      inject: [ADMIN_ACTION_REPOSITORY, ID_GENERATOR, CLOCK],
      useFactory: (actions: AdminActionRepository, ids: IdGenerator, clock: Clock) =>
        new RecordAdminAction(actions, ids, clock),
    },
  ],
  exports: [ADMIN_ACTION_REPOSITORY, ADMIN_AUDIT],
})
export class AdminAuditModule {}
