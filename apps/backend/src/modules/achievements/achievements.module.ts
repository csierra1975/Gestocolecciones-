import { Inject, Module, type OnModuleInit } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../shared-kernel/application/ports/domain-event-publisher.js';
import type { InProcessEventBus } from '../../shared-kernel/infrastructure/in-process-event-bus.js';
import { EVENT_BUS } from '../../shared-kernel/shared-kernel.module.js';
import { ChallengesModule, CountChallengesWon } from '../challenges/index.js';
import { CollectionsModule, CountCataloguedItems } from '../collections/index.js';
import { FindProfiles, GetPublicProfile, ProfilesModule } from '../profiles/index.js';
import { HasCompletedSet, SetsModule } from '../sets/index.js';
import { CountRatingsGiven, SocialModule } from '../social/index.js';
import { CountCompletedTrades, TradingModule } from '../trading/index.js';
import {
  ACHIEVEMENT_TRIGGERS,
  EvaluateAchievements,
  ListMyAchievements,
  ListPublicAchievements,
  SetAchievementVisibility,
} from './application/achievement-use-cases.js';
import {
  ACHIEVEMENT_REPOSITORY,
  type AchievementRepository,
} from './application/ports/achievement-repository.js';
import {
  ACHIEVEMENT_FACTS_SOURCE,
  ACHIEVEMENT_PEOPLE,
  type AchievementFacts,
  type AchievementPeople,
} from './application/ports/achievement-sources.js';
import {
  ModuleAchievementFacts,
  ProfilesAchievementPeople,
} from './infrastructure/achievements-adapters.js';
import { DrizzleAchievementRepository } from './infrastructure/persistence/drizzle-achievement-repository.js';
import {
  MyAchievementsController,
  PublicAchievementsController,
} from './interface/achievements.controller.js';

/** Logros e insignias: un motor de reglas que escucha eventos de dominio (ADR 059). */
@Module({
  imports: [
    ChallengesModule,
    CollectionsModule,
    ProfilesModule,
    SetsModule,
    SocialModule,
    TradingModule,
  ],
  controllers: [MyAchievementsController, PublicAchievementsController],
  providers: [
    {
      provide: ACHIEVEMENT_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleAchievementRepository(db),
    },
    {
      provide: ACHIEVEMENT_FACTS_SOURCE,
      inject: [
        CountCataloguedItems,
        HasCompletedSet,
        CountCompletedTrades,
        CountRatingsGiven,
        CountChallengesWon,
      ],
      useFactory: (
        catalogued: CountCataloguedItems,
        sets: HasCompletedSet,
        trades: CountCompletedTrades,
        ratings: CountRatingsGiven,
        challenges: CountChallengesWon,
      ) => new ModuleAchievementFacts(catalogued, sets, trades, ratings, challenges),
    },
    {
      provide: ACHIEVEMENT_PEOPLE,
      inject: [FindProfiles, GetPublicProfile],
      useFactory: (find: FindProfiles, get: GetPublicProfile) =>
        new ProfilesAchievementPeople(find, get),
    },
    {
      provide: EvaluateAchievements,
      inject: [
        ACHIEVEMENT_REPOSITORY,
        ACHIEVEMENT_FACTS_SOURCE,
        ACHIEVEMENT_PEOPLE,
        CLOCK,
        DOMAIN_EVENT_PUBLISHER,
      ],
      useFactory: (
        achievements: AchievementRepository,
        facts: AchievementFacts,
        people: AchievementPeople,
        clock: Clock,
        events: DomainEventPublisher,
      ) => new EvaluateAchievements(achievements, facts, people, clock, events),
    },
    {
      provide: ListMyAchievements,
      inject: [ACHIEVEMENT_REPOSITORY, EvaluateAchievements],
      useFactory: (achievements: AchievementRepository, evaluate: EvaluateAchievements) =>
        new ListMyAchievements(achievements, evaluate),
    },
    {
      provide: SetAchievementVisibility,
      inject: [ACHIEVEMENT_REPOSITORY],
      useFactory: (achievements: AchievementRepository) =>
        new SetAchievementVisibility(achievements),
    },
    {
      provide: ListPublicAchievements,
      inject: [ACHIEVEMENT_REPOSITORY, ACHIEVEMENT_PEOPLE],
      useFactory: (achievements: AchievementRepository, people: AchievementPeople) =>
        new ListPublicAchievements(achievements, people),
    },
  ],
})
export class AchievementsModule implements OnModuleInit {
  constructor(
    @Inject(EVENT_BUS) private readonly bus: InProcessEventBus,
    @Inject(EvaluateAchievements) private readonly evaluate: EvaluateAchievements,
  ) {}

  /** Se suscribe a los eventos que despiertan alguna regla. */
  onModuleInit(): void {
    for (const type of ACHIEVEMENT_TRIGGERS) {
      this.bus.subscribe(type, (event) => this.evaluate.onEvent(event));
    }
  }
}
