import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  RATE_LIMITER,
  type RateLimiter,
} from '../../shared-kernel/application/ports/rate-limiter.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import { CatalogModule, ListPlatforms } from '../catalog/index.js';
import {
  AddItem,
  CollectionsModule,
  DeleteItem,
  GetCollection,
  ListItems,
} from '../collections/index.js';
import { MetadataModule, SearchGames } from '../metadata/index.js';
import { GetCollectionType, TypeSystemModule } from '../type-system/index.js';
import {
  DownloadExport,
  GetExport,
  RunExport,
  StartExport,
} from './application/export.use-cases.js';
import {
  EXPORT_FILE_FORMATS,
  type ExportFileFormat,
  type ExportFileFormats,
} from './application/ports/export-file-format.js';
import {
  EXPORT_JOB_REPOSITORY,
  type ExportJobRepository,
} from './application/ports/export-job-repository.js';
import { EXPORT_QUEUE, type ExportQueue } from './application/ports/export-queue.js';
import { EXPORT_SOURCE, type ExportSource } from './application/ports/export-source.js';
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
import { CollectionsExportSource } from './infrastructure/collections-export-source.js';
import { CsvExportFormat } from './infrastructure/formats/csv-export-format.js';
import { JsonExportFormat } from './infrastructure/formats/json-export-format.js';
import { DrizzleExportJobRepository } from './infrastructure/persistence/drizzle-export-job-repository.js';
import { CsvImportFormat } from './infrastructure/formats/csv-import-format.js';
import { BullMqImportQueue } from './infrastructure/jobs/bullmq-import-queue.js';
import { MetadataGameFinder } from './infrastructure/metadata-game-finder.js';
import { DrizzleBarcodeIndex } from './infrastructure/persistence/drizzle-barcode-index.js';
import { DrizzleImportJobRepository } from './infrastructure/persistence/drizzle-import-job-repository.js';
import { ConfirmBarcode, LookupBarcode } from './application/barcode-use-cases.js';
import { BarcodesController } from './interface/barcodes.controller.js';
import { ExportsController } from './interface/exports.controller.js';
import { ImportsController } from './interface/imports.controller.js';

/**
 * Importación (y exportación) de colecciones (ADR 032). Solo usa los casos de uso públicos de
 * collections, type-system, catalog y metadata.
 */
@Module({
  imports: [CollectionsModule, TypeSystemModule, CatalogModule, MetadataModule],
  controllers: [ImportsController, ExportsController, BarcodesController],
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
      provide: LookupBarcode,
      inject: [BARCODE_INDEX],
      useFactory: (barcodes: BarcodeIndex) => new LookupBarcode(barcodes),
    },
    {
      provide: ConfirmBarcode,
      inject: [BARCODE_INDEX, RATE_LIMITER, CLOCK],
      useFactory: (barcodes: BarcodeIndex, limiter: RateLimiter, clock: Clock) =>
        new ConfirmBarcode(barcodes, limiter, clock),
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
      provide: EXPORT_JOB_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleExportJobRepository(db),
    },
    {
      provide: EXPORT_FILE_FORMATS,
      useValue: new Map(
        [new CsvExportFormat(), new JsonExportFormat()].map((format: ExportFileFormat) => [
          format.name,
          format,
        ]),
      ),
    },
    {
      provide: EXPORT_SOURCE,
      inject: [GetCollection, GetCollectionType, ListPlatforms, ListItems],
      useFactory: (
        getCollection: GetCollection,
        getType: GetCollectionType,
        listPlatforms: ListPlatforms,
        listItems: ListItems,
      ) => new CollectionsExportSource({ getCollection, getType, listPlatforms, listItems }),
    },
    {
      provide: RunExport,
      inject: [EXPORT_SOURCE, EXPORT_JOB_REPOSITORY, EXPORT_FILE_FORMATS, CLOCK],
      useFactory: (
        source: ExportSource,
        jobs: ExportJobRepository,
        formats: ExportFileFormats,
        clock: Clock,
      ) => new RunExport({ source, jobs, formats, clock }),
    },
    {
      provide: IMPORT_QUEUE,
      inject: [APP_CONFIG, IdentifyImport, RunImport, RunExport],
      useFactory: (
        config: AppConfig,
        identify: IdentifyImport,
        run: RunImport,
        runExport: RunExport,
      ) =>
        new BullMqImportQueue(
          {
            identify: (id) => identify.execute(id),
            run: (id) => run.execute(id),
            export: (id) => runExport.execute(id),
          },
          { redisUrl: config.REDIS_URL },
        ),
    },
    // La misma cola atiende las exportaciones.
    { provide: EXPORT_QUEUE, useExisting: IMPORT_QUEUE },
    {
      provide: StartExport,
      inject: [EXPORT_SOURCE, EXPORT_JOB_REPOSITORY, EXPORT_QUEUE, ID_GENERATOR, CLOCK],
      useFactory: (
        source: ExportSource,
        jobs: ExportJobRepository,
        queue: ExportQueue,
        ids: IdGenerator,
        clock: Clock,
      ) => new StartExport({ source, jobs, queue, ids, clock }),
    },
    {
      provide: GetExport,
      inject: [EXPORT_JOB_REPOSITORY],
      useFactory: (jobs: ExportJobRepository) => new GetExport(jobs),
    },
    {
      provide: DownloadExport,
      inject: [EXPORT_JOB_REPOSITORY, EXPORT_FILE_FORMATS, CLOCK],
      useFactory: (jobs: ExportJobRepository, formats: ExportFileFormats, clock: Clock) =>
        new DownloadExport(jobs, formats, clock),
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
