import { Module, type DynamicModule } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { ConfigModule } from './config/config.module.js';
import type { AppConfig } from './config/env.schema.js';
import { DatabaseModule } from './infrastructure/database/database.module.js';
import { EmailModule } from './infrastructure/email/email.module.js';
import { RateLimitModule } from './infrastructure/rate-limit/rate-limit.module.js';
import { RedisModule } from './infrastructure/redis/redis.module.js';
import { CollectionsModule } from './modules/collections/index.js';
import { CatalogModule } from './modules/catalog/index.js';
import { HealthModule } from './modules/health/index.js';
import { IdentityModule } from './modules/identity/index.js';
import { ImportExportModule } from './modules/import-export/index.js';
import { MediaModule } from './modules/media/index.js';
import { MetadataModule } from './modules/metadata/index.js';
import { ProfilesModule } from './modules/profiles/index.js';
import { ShowcaseModule } from './modules/showcase/index.js';
import { ActivityModule } from './modules/activity/index.js';
import { MessagingModule } from './modules/messaging/index.js';
import { BoardModule } from './modules/board/index.js';
import { NewsModule } from './modules/news/index.js';
import { AppraisalModule } from './modules/appraisal/index.js';
import { SetsModule } from './modules/sets/index.js';
import { LoansModule } from './modules/loans/index.js';
import { AgreementsModule } from './modules/agreements/index.js';
import { AchievementsModule } from './modules/achievements/index.js';
import { ChallengesModule } from './modules/challenges/index.js';
import { ValuationModule } from './modules/valuation/index.js';
import { ExchangeRatesModule } from './modules/exchange-rates/index.js';
import { WishlistModule } from './modules/wishlist/index.js';
import { TradingModule } from './modules/trading/index.js';
import { ModerationModule } from './modules/moderation/index.js';
import { NotificationsModule } from './modules/notifications/index.js';
import { SocialModule } from './modules/social/index.js';
import { TypeSystemModule } from './modules/type-system/index.js';
import { SharedKernelModule } from './shared-kernel/shared-kernel.module.js';
import { buildLoggerOptions } from './bootstrap/logger.options.js';

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(config),
        LoggerModule.forRoot(buildLoggerOptions(config)),
        SharedKernelModule,
        DatabaseModule,
        RedisModule,
        EmailModule,
        RateLimitModule,
        HealthModule,
        IdentityModule,
        TypeSystemModule,
        ExchangeRatesModule,
        CollectionsModule,
        CatalogModule,
        MetadataModule,
        MediaModule,
        ImportExportModule,
        ProfilesModule,
        ShowcaseModule,
        ActivityModule,
        SocialModule,
        NotificationsModule,
        MessagingModule,
        TradingModule,
        BoardModule,
        NewsModule,
        WishlistModule,
        LoansModule,
        AgreementsModule,
        SetsModule,
        ChallengesModule,
        ValuationModule,
        AchievementsModule,
        AppraisalModule,
        ModerationModule,
      ],
    };
  }
}
