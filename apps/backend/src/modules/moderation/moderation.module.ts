import { Module } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import {
  RATE_LIMITER,
  type RateLimiter,
} from '../../shared-kernel/application/ports/rate-limiter.js';
import { CollectionsModule, FindPublicContent } from '../collections/index.js';
import { FindProfiles, GetPublicProfile, ProfilesModule, SeverFollows } from '../profiles/index.js';
import { FindComment, RemoveComment, SocialModule } from '../social/index.js';
import {
  BlockUser,
  GetBlockStatus,
  ListAudit,
  ListBlocks,
  UnblockUser,
} from './application/block-use-cases.js';
import { AUDIT_LOG, type AuditLog } from './application/ports/audit-log.js';
import { BLOCK_REPOSITORY, type BlockRepository } from './application/ports/block-repository.js';
import {
  COMMENT_REMOVER,
  FOLLOWS,
  PEOPLE,
  REPORT_TARGETS,
  type CommentRemover,
  type Follows,
  type People,
  type ReportTargets,
} from './application/ports/moderation-sources.js';
import { REPORT_REPOSITORY, type ReportRepository } from './application/ports/report-repository.js';
import {
  CountConfirmedReports,
  CreateReport,
  GetReport,
  ListReports,
  ResolveReport,
} from './application/report-use-cases.js';
import {
  ModuleReportTargets,
  ProfilesFollows,
  ProfilesPeople,
  SocialCommentRemover,
} from './infrastructure/moderation-adapters.js';
import {
  DrizzleAuditLog,
  DrizzleReportRepository,
} from './infrastructure/persistence/drizzle-moderation-repositories.js';
import { BlockCheckerModule } from './block-checker.module.js';
import {
  BlocksController,
  ModerationController,
  ReportsController,
} from './interface/moderation.controller.js';

/** Denuncias, bloqueos y cola de moderación auditada (ADR 043). */
@Module({
  imports: [BlockCheckerModule, CollectionsModule, ProfilesModule, SocialModule],
  controllers: [ReportsController, ModerationController, BlocksController],
  exports: [BlockCheckerModule, CountConfirmedReports],
  providers: [
    {
      provide: REPORT_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleReportRepository(db),
    },
    {
      provide: AUDIT_LOG,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleAuditLog(db),
    },
    {
      provide: PEOPLE,
      inject: [FindProfiles, GetPublicProfile],
      useFactory: (find: FindProfiles, get: GetPublicProfile) => new ProfilesPeople(find, get),
    },
    {
      provide: FOLLOWS,
      inject: [SeverFollows],
      useFactory: (sever: SeverFollows) => new ProfilesFollows(sever),
    },
    {
      provide: REPORT_TARGETS,
      inject: [FindComment, FindPublicContent, PEOPLE],
      useFactory: (comment: FindComment, content: FindPublicContent, people: People) =>
        new ModuleReportTargets(comment, content, people),
    },
    {
      provide: COMMENT_REMOVER,
      inject: [RemoveComment],
      useFactory: (remove: RemoveComment) => new SocialCommentRemover(remove),
    },
    {
      provide: CountConfirmedReports,
      inject: [REPORT_REPOSITORY],
      useFactory: (reports: ReportRepository) => new CountConfirmedReports(reports),
    },
    {
      provide: CreateReport,
      inject: [REPORT_REPOSITORY, REPORT_TARGETS, RATE_LIMITER, ID_GENERATOR, CLOCK],
      useFactory: (
        reports: ReportRepository,
        targets: ReportTargets,
        limiter: RateLimiter,
        ids: IdGenerator,
        clock: Clock,
      ) => new CreateReport(reports, targets, limiter, ids, clock),
    },
    {
      provide: ListReports,
      inject: [REPORT_REPOSITORY, PEOPLE, AUDIT_LOG, ID_GENERATOR, CLOCK],
      useFactory: (
        reports: ReportRepository,
        people: People,
        log: AuditLog,
        ids: IdGenerator,
        clock: Clock,
      ) => new ListReports(reports, people, log, ids, clock),
    },
    {
      provide: GetReport,
      inject: [REPORT_REPOSITORY, PEOPLE, AUDIT_LOG, ID_GENERATOR, CLOCK],
      useFactory: (
        reports: ReportRepository,
        people: People,
        log: AuditLog,
        ids: IdGenerator,
        clock: Clock,
      ) => new GetReport(reports, people, log, ids, clock),
    },
    {
      provide: ResolveReport,
      inject: [REPORT_REPOSITORY, COMMENT_REMOVER, PEOPLE, AUDIT_LOG, ID_GENERATOR, CLOCK],
      useFactory: (
        reports: ReportRepository,
        remover: CommentRemover,
        people: People,
        log: AuditLog,
        ids: IdGenerator,
        clock: Clock,
      ) => new ResolveReport(reports, remover, people, log, ids, clock),
    },
    {
      provide: ListAudit,
      inject: [AUDIT_LOG, PEOPLE, ID_GENERATOR, CLOCK],
      useFactory: (log: AuditLog, people: People, ids: IdGenerator, clock: Clock) =>
        new ListAudit(log, people, ids, clock),
    },
    {
      provide: BlockUser,
      inject: [BLOCK_REPOSITORY, PEOPLE, FOLLOWS, CLOCK],
      useFactory: (blocks: BlockRepository, people: People, follows: Follows, clock: Clock) =>
        new BlockUser(blocks, people, follows, clock),
    },
    {
      provide: UnblockUser,
      inject: [BLOCK_REPOSITORY, PEOPLE],
      useFactory: (blocks: BlockRepository, people: People) => new UnblockUser(blocks, people),
    },
    {
      provide: GetBlockStatus,
      inject: [BLOCK_REPOSITORY, PEOPLE],
      useFactory: (blocks: BlockRepository, people: People) => new GetBlockStatus(blocks, people),
    },
    {
      provide: ListBlocks,
      inject: [BLOCK_REPOSITORY, PEOPLE],
      useFactory: (blocks: BlockRepository, people: People) => new ListBlocks(blocks, people),
    },
  ],
})
export class ModerationModule {}
