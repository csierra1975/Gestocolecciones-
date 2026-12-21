// Esquema Drizzle: cada módulo define sus tablas en su carpeta infrastructure y se
// reexportan aquí para drizzle-kit y para el cliente tipado.
export * from '../../../modules/identity/infrastructure/persistence/identity.schema.js';
export * from '../../../modules/collections/infrastructure/persistence/collections.schema.js';
export * from '../../../modules/catalog/infrastructure/persistence/catalog.schema.js';
export * from '../../../modules/media/infrastructure/persistence/media.schema.js';
export * from '../../../modules/import-export/infrastructure/persistence/import-export.schema.js';
export * from '../../../modules/profiles/infrastructure/persistence/profiles.schema.js';
export * from '../../../modules/activity/infrastructure/persistence/activity.schema.js';
export * from '../../../modules/social/infrastructure/persistence/social.schema.js';
export * from '../../../modules/notifications/infrastructure/persistence/notifications.schema.js';
export * from '../../../modules/messaging/infrastructure/persistence/messaging.schema.js';
export * from '../../../modules/moderation/infrastructure/persistence/moderation.schema.js';
export * from '../../../modules/trading/infrastructure/persistence/trading.schema.js';
export * from '../../../modules/board/infrastructure/persistence/board.schema.js';
export * from '../../../modules/news/infrastructure/persistence/news.schema.js';
export * from '../../../modules/wishlist/infrastructure/persistence/wishlist.schema.js';
export * from '../../../modules/loans/infrastructure/persistence/loans.schema.js';
export * from '../../../modules/sets/infrastructure/persistence/sets.schema.js';
export * from '../../../modules/achievements/infrastructure/persistence/achievements.schema.js';
export * from '../../../modules/challenges/infrastructure/persistence/challenges.schema.js';
export * from '../../../modules/valuation/infrastructure/persistence/valuation.schema.js';
export * from '../../../modules/agreements/infrastructure/persistence/agreements.schema.js';
export * from '../../../modules/exchange-rates/infrastructure/persistence/exchange-rates.schema.js';
