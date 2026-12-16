import { Global, Module } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { BLOCK_CHECKER } from '../../shared-kernel/application/ports/block-checker.js';
import { AreBlocked } from './application/block-use-cases.js';
import { BLOCK_REPOSITORY, type BlockRepository } from './application/ports/block-repository.js';
import { DrizzleBlockRepository } from './infrastructure/persistence/drizzle-moderation-repositories.js';

/**
 * Los bloqueos, separados del resto de moderation y globales: social y profiles necesitan
 * consultarlos, pero moderation depende de ellos, así que no pueden importar ModerationModule
 * (ADR 057). Expone el puerto `BLOCK_CHECKER` del shared-kernel.
 */
@Global()
@Module({
  providers: [
    {
      provide: BLOCK_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleBlockRepository(db),
    },
    {
      provide: AreBlocked,
      inject: [BLOCK_REPOSITORY],
      useFactory: (blocks: BlockRepository) => new AreBlocked(blocks),
    },
    {
      provide: BLOCK_CHECKER,
      inject: [AreBlocked],
      useFactory: (query: AreBlocked) => ({
        areBlocked: (firstId: string, secondId: string) => query.execute({ firstId, secondId }),
      }),
    },
  ],
  exports: [BLOCK_REPOSITORY, AreBlocked, BLOCK_CHECKER],
})
export class BlockCheckerModule {}
