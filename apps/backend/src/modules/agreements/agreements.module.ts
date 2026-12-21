import { Module } from '@nestjs/common';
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
import {
  RATE_LIMITER,
  type RateLimiter,
} from '../../shared-kernel/application/ports/rate-limiter.js';
import {
  CollectionsModule,
  FindTradableItem,
  HandOverReservedItems,
  ReleaseReservedItems,
  ReserveItems,
} from '../collections/index.js';
import { AreBlocked, ModerationModule } from '../moderation/index.js';
import { FindProfiles, GetPublicProfile, ProfilesModule } from '../profiles/index.js';
import {
  AcceptAgreement,
  CancelAgreement,
  ConfirmAgreement,
  GetAgreement,
  ListAgreements,
  ProposeAgreement,
  RejectAgreement,
} from './application/agreement-use-cases.js';
import {
  AGREEMENT_REPOSITORY,
  type AgreementRepository,
} from './application/ports/agreement-repository.js';
import {
  BLOCKS,
  DIRECTORY,
  INVENTORY,
  type Blocks,
  type Directory,
  type Inventory,
} from './application/ports/parties.js';
import {
  CollectionsInventory,
  ModerationBlocks,
  ProfilesDirectory,
} from './infrastructure/agreements-adapters.js';
import { DrizzleAgreementRepository } from './infrastructure/persistence/drizzle-agreement-repository.js';
import { AgreementsController } from './interface/agreements.controller.js';

type Closing = typeof RejectAgreement | typeof CancelAgreement;
const closing = (useCase: Closing) => ({
  provide: useCase,
  inject: [AGREEMENT_REPOSITORY, DIRECTORY, INVENTORY, CLOCK, DOMAIN_EVENT_PUBLISHER],
  useFactory: (
    agreements: AgreementRepository,
    directory: Directory,
    inventory: Inventory,
    clock: Clock,
    events: DomainEventPublisher,
  ) => new useCase(agreements, directory, inventory, clock, events),
});

/** Constancia de acuerdos de compraventa o intercambio, con reserva de ítems (ADR 074). */
@Module({
  imports: [CollectionsModule, ProfilesModule, ModerationModule],
  controllers: [AgreementsController],
  providers: [
    {
      provide: AGREEMENT_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleAgreementRepository(db),
    },
    {
      provide: INVENTORY,
      inject: [FindTradableItem, ReserveItems, ReleaseReservedItems, HandOverReservedItems],
      useFactory: (
        find: FindTradableItem,
        reserve: ReserveItems,
        release: ReleaseReservedItems,
        handOver: HandOverReservedItems,
      ) => new CollectionsInventory(find, reserve, release, handOver),
    },
    {
      provide: DIRECTORY,
      inject: [FindProfiles, GetPublicProfile],
      useFactory: (find: FindProfiles, get: GetPublicProfile) => new ProfilesDirectory(find, get),
    },
    {
      provide: BLOCKS,
      inject: [AreBlocked],
      useFactory: (query: AreBlocked) => new ModerationBlocks(query),
    },
    {
      provide: ProposeAgreement,
      inject: [
        AGREEMENT_REPOSITORY,
        DIRECTORY,
        INVENTORY,
        BLOCKS,
        RATE_LIMITER,
        ID_GENERATOR,
        CLOCK,
        DOMAIN_EVENT_PUBLISHER,
      ],
      useFactory: (
        agreements: AgreementRepository,
        directory: Directory,
        inventory: Inventory,
        blocks: Blocks,
        limiter: RateLimiter,
        ids: IdGenerator,
        clock: Clock,
        events: DomainEventPublisher,
      ) =>
        new ProposeAgreement(agreements, directory, inventory, blocks, limiter, ids, clock, events),
    },
    {
      provide: AcceptAgreement,
      inject: [AGREEMENT_REPOSITORY, DIRECTORY, INVENTORY, BLOCKS, CLOCK, DOMAIN_EVENT_PUBLISHER],
      useFactory: (
        agreements: AgreementRepository,
        directory: Directory,
        inventory: Inventory,
        blocks: Blocks,
        clock: Clock,
        events: DomainEventPublisher,
      ) => new AcceptAgreement(agreements, directory, inventory, blocks, clock, events),
    },
    closing(RejectAgreement),
    closing(CancelAgreement),
    {
      provide: ConfirmAgreement,
      inject: [AGREEMENT_REPOSITORY, DIRECTORY, INVENTORY, CLOCK, DOMAIN_EVENT_PUBLISHER],
      useFactory: (
        agreements: AgreementRepository,
        directory: Directory,
        inventory: Inventory,
        clock: Clock,
        events: DomainEventPublisher,
      ) => new ConfirmAgreement(agreements, directory, inventory, clock, events),
    },
    {
      provide: GetAgreement,
      inject: [AGREEMENT_REPOSITORY, DIRECTORY],
      useFactory: (agreements: AgreementRepository, directory: Directory) =>
        new GetAgreement(agreements, directory),
    },
    {
      provide: ListAgreements,
      inject: [AGREEMENT_REPOSITORY, DIRECTORY],
      useFactory: (agreements: AgreementRepository, directory: Directory) =>
        new ListAgreements(agreements, directory),
    },
  ],
})
export class AgreementsModule {}
