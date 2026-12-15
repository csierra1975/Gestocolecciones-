import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import { CatalogModule, ListPlatforms } from '../catalog/index.js';
import { AddItem, CollectionsModule, DeleteItem, GetCollection } from '../collections/index.js';
import { MetadataModule, SearchGames } from '../metadata/index.js';
import { GetCollectionType, TypeSystemModule } from '../type-system/index.js';
import { GetImportTemplate } from './application/get-import-template.use-case.js';
import { IdentifyImport } from './application/identify-import.use-case.js';
import { BARCODE_INDEX, type BarcodeIndex } from './application/ports/barcode-index.js';
import { GAME_FINDER, type GameFinder } from './application/ports/game-finder.js';
import { IMPORT_FORMAT, type ImportFormat } from './application/ports/import-format.js';
import {
  IMPORT_JOB_REPOSITORY,
  type ImportJobRepository,
} from './application/ports/import-job-repository.js';
import { IMPORT_QUEUE, type ImportQueue } from './application/ports/import-queue.js';
import { IMPORT_TARGET, type ImportTarget } from './application/ports/import-target.js';
import {
  ConfirmImport,
  GetImport,
  SelectImportRow,
  UndoImport,
} from './application/review-import.use-cases.js';
import { RunImport } from './application/run-import.use-case.js';
import { StartImport } from './application/start-import.use-case.js';
import { CollectionsImportTarget } from './infrastructure/collections-import-target.js';
import { CsvImportFormat } from './infrastructure/formats/csv-import-format.js';
import { BullMqImportQueue } from './infrastructure/jobs/bullmq-import-queue.js';
import { MetadataGameFinder } from './infrastructure/metadata-game-finder.js';
import { DrizzleBarcodeIndex } from './infrastructure/persistence/drizzle-barcode-index.js';
import { DrizzleImportJobRepository } from './infrastructure/persistence/drizzle-import-job-repository.js';
import { ImportsController } from './interface/imports.controller.js';

/**
 * Importación (y exportación) de colecciones (ADR 032). Solo usa los casos de uso públicos de
 * collections, type-system, catalog y metadata.
 */
@Module({
  imports: [CollectionsModule, TypeSystemModule, CatalogModule, MetadataModule],
  controllers: [ImportsController],
  providers: [
    {
      provide: IMPORT_JOB_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleImportJobRepository(db),
    },
    {
      provide: BARCODE_INDEX,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleBarcodeIndex(db),
    },
    { provide: IMPORT_FORMAT, useValue: new CsvImportFormat() },
    {
      provide: GAME_FINDER,
      inject: [SearchGames],
      useFactory: (searchGames: SearchGames) => new MetadataGameFinder(searchGames),
    },
    {
      provide: IMPORT_TARGET,
      inject: [GetCollection, GetCollectionType, ListPlatforms, AddItem, DeleteItem],
      useFactory: (
        getCollection: GetCollection,
        getType: GetCollectionType,
        listPlatforms: ListPlatforms,
        addItem: AddItem,
        deleteItem: DeleteItem,
      ) =>
        new CollectionsImportTarget({ getCollection, getType, listPlatforms, addItem, deleteItem }),
    },
    {
      provide: IdentifyImport,
      inject: [IMPORT_JOB_REPOSITORY, BARCODE_INDEX, GAME_FINDER, CLOCK],
      useFactory: (
        jobs: ImportJobRepository,
        barcodes: BarcodeIndex,
        games: GameFinder,
        clock: Clock,
      ) => new IdentifyImport(jobs, barcodes, games, clock),
    },
    {
      provide: RunImport,
      inject: [IMPORT_JOB_REPOSITORY, IMPORT_TARGET, BARCODE_INDEX, CLOCK],
      useFactory: (
        jobs: ImportJobRepository,
        target: ImportTarget,
        barcodes: BarcodeIndex,
        clock: Clock,
      ) => new RunImport(jobs, target, barcodes, clock),
    },
    {
      provide: IMPORT_QUEUE,
      inject: [APP_CONFIG, IdentifyImport, RunImport],
      useFactory: (config: AppConfig, identify: IdentifyImport, run: RunImport) =>
        new BullMqImportQueue(
          {
            identify: (id) => identify.execute(id),
            run: (id) => run.execute(id),
          },
          { redisUrl: config.REDIS_URL },
        ),
    },
    {
      provide: StartImport,
      inject: [
        IMPORT_TARGET,
        IMPORT_FORMAT,
        IMPORT_JOB_REPOSITORY,
        IMPORT_QUEUE,
        ID_GENERATOR,
        CLOCK,
      ],
      useFactory: (
        target: ImportTarget,
        format: ImportFormat,
        jobs: ImportJobRepository,
        queue: ImportQueue,
        ids: IdGenerator,
        clock: Clock,
      ) => new StartImport({ target, format, jobs, queue, ids, clock }),
    },
    {
      provide: GetImport,
      inject: [IMPORT_JOB_REPOSITORY],
      useFactory: (jobs: ImportJobRepository) => new GetImport(jobs),
    },
    {
      provide: SelectImportRow,
      inject: [IMPORT_JOB_REPOSITORY, CLOCK],
      useFactory: (jobs: ImportJobRepository, clock: Clock) => new SelectImportRow(jobs, clock),
    },
    {
      provide: ConfirmImport,
      inject: [IMPORT_JOB_REPOSITORY, IMPORT_QUEUE, CLOCK],
      useFactory: (jobs: ImportJobRepository, queue: ImportQueue, clock: Clock) =>
        new ConfirmImport(jobs, queue, clock),
    },
    {
      provide: UndoImport,
      inject: [IMPORT_JOB_REPOSITORY, IMPORT_TARGET, CLOCK],
      useFactory: (jobs: ImportJobRepository, target: ImportTarget, clock: Clock) =>
        new UndoImport(jobs, target, clock),
    },
    {
      provide: GetImportTemplate,
      inject: [IMPORT_TARGET],
      useFactory: (target: ImportTarget) => new GetImportTemplate(target),
    },
  ],
})
export class ImportExportModule {}
