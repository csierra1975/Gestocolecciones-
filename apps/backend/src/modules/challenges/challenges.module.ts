import { Inject, Logger, Module, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import {
  BLOCK_CHECKER,
  type BlockChecker,
} from '../../shared-kernel/application/ports/block-checker.js';
import { ADMIN_AUDIT, type AdminAudit } from '../../shared-kernel/application/ports/admin-audit.js';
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
import { CollectionsModule, FindPublicContent } from '../collections/index.js';
import { FindProfiles, ProfilesModule } from '../profiles/index.js';
import {
  CountChallengesWon,
  CreateChallenge,
  EnterChallenge,
  GetChallenge,
  GetMyParticipation,
  ListChallenges,
  PublishChallengeResults,
  VoteInChallenge,
} from './application/challenge-use-cases.js';
import {
  CHALLENGE_REPOSITORY,
  type ChallengeRepository,
} from './application/ports/challenge-repository.js';
import {
  CHALLENGE_PEOPLE,
  PUBLIC_TARGETS,
  type ChallengePeople,
  type PublicTargets,
} from './application/ports/challenge-sources.js';
import {
  CollectionsPublicTargets,
  ProfilesChallengePeople,
} from './infrastructure/challenges-adapters.js';
import { DrizzleChallengeRepository } from './infrastructure/persistence/drizzle-challenge-repository.js';
import { ChallengesController } from './interface/challenges.controller.js';

const logger = new Logger('Challenges');
const MINUTE_MS = 60_000;

/** Retos y eventos con inscripción, votación y resultados (ADR 060). */
@Module({
  imports: [CollectionsModule, ProfilesModule],
  controllers: [ChallengesController],
  providers: [
    {
      provide: CHALLENGE_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleChallengeRepository(db),
    },
    {
      provide: PUBLIC_TARGETS,
      inject: [FindPublicContent],
      useFactory: (content: FindPublicContent) => new CollectionsPublicTargets(content),
    },
    {
      provide: CHALLENGE_PEOPLE,
      inject: [FindProfiles],
      useFactory: (profiles: FindProfiles) => new ProfilesChallengePeople(profiles),
    },
    {
      provide: CreateChallenge,
      inject: [CHALLENGE_REPOSITORY, ID_GENERATOR, CLOCK, ADMIN_AUDIT],
      useFactory: (
        challenges: ChallengeRepository,
        ids: IdGenerator,
        clock: Clock,
        audit: AdminAudit,
      ) => new CreateChallenge(challenges, ids, clock, audit),
    },
    {
      provide: ListChallenges,
      inject: [CHALLENGE_REPOSITORY, CLOCK],
      useFactory: (challenges: ChallengeRepository, clock: Clock) =>
        new ListChallenges(challenges, clock),
    },
    {
      provide: GetChallenge,
      inject: [CHALLENGE_REPOSITORY, PUBLIC_TARGETS, CHALLENGE_PEOPLE, CLOCK],
      useFactory: (
        challenges: ChallengeRepository,
        targets: PublicTargets,
        people: ChallengePeople,
        clock: Clock,
      ) => new GetChallenge(challenges, targets, people, clock),
    },
    {
      provide: GetMyParticipation,
      inject: [CHALLENGE_REPOSITORY],
      useFactory: (challenges: ChallengeRepository) => new GetMyParticipation(challenges),
    },
    {
      provide: EnterChallenge,
      inject: [CHALLENGE_REPOSITORY, PUBLIC_TARGETS, CHALLENGE_PEOPLE, ID_GENERATOR, CLOCK],
      useFactory: (
        challenges: ChallengeRepository,
        targets: PublicTargets,
        people: ChallengePeople,
        ids: IdGenerator,
        clock: Clock,
      ) => new EnterChallenge(challenges, targets, people, ids, clock),
    },
    {
      provide: VoteInChallenge,
      inject: [CHALLENGE_REPOSITORY, PUBLIC_TARGETS, CHALLENGE_PEOPLE, BLOCK_CHECKER, CLOCK],
      useFactory: (
        challenges: ChallengeRepository,
        targets: PublicTargets,
        people: ChallengePeople,
        blocks: BlockChecker,
        clock: Clock,
      ) => new VoteInChallenge(challenges, targets, people, blocks, clock),
    },
    {
      provide: PublishChallengeResults,
      inject: [CHALLENGE_REPOSITORY, DOMAIN_EVENT_PUBLISHER, CLOCK],
      useFactory: (challenges: ChallengeRepository, events: DomainEventPublisher, clock: Clock) =>
        new PublishChallengeResults(challenges, events, clock),
    },
    {
      provide: CountChallengesWon,
      inject: [CHALLENGE_REPOSITORY],
      useFactory: (challenges: ChallengeRepository) => new CountChallengesWon(challenges),
    },
  ],
  exports: [CountChallengesWon, PublishChallengeResults],
})
export class ChallengesModule implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(PublishChallengeResults) private readonly results: PublishChallengeResults,
  ) {}

  /** Pasada periódica (si está activada): una a la vez, y un fallo nunca tumba el servidor. */
  onModuleInit(): void {
    if (!this.config.CHALLENGES_RESULTS_ENABLED) return;
    this.timer = setInterval(
      () => void this.pass(),
      this.config.CHALLENGES_RESULTS_INTERVAL_MINUTES * MINUTE_MS,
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
      const done = await runJob('challenge-results', () => this.results.execute());
      if (done > 0) logger.log(`Retos con resultados: ${String(done)}`);
    } catch (error) {
      logger.error({ err: error }, 'Fallo al dar los resultados de los retos');
    } finally {
      this.running = false;
    }
  }
}
