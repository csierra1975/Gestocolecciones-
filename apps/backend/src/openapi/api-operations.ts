import { currentUserSchema } from '@gestocolecciones/contracts';
import { COLLECTIONS_OPERATIONS, ITEMS_OPERATIONS } from '../modules/collections/index.js';
import { CATALOG_OPERATIONS } from '../modules/catalog/index.js';
import { HEALTH_OPERATIONS } from '../modules/health/index.js';
import { IDENTITY_OPERATIONS } from '../modules/identity/index.js';
import { BARCODES_OPERATIONS, IMPORT_EXPORT_OPERATIONS } from '../modules/import-export/index.js';
import { PROFILES_OPERATIONS } from '../modules/profiles/index.js';
import { SHARE_OPERATIONS, SHOWCASE_OPERATIONS } from '../modules/showcase/index.js';
import { ACTIVITY_OPERATIONS } from '../modules/activity/index.js';
import { MESSAGING_OPERATIONS } from '../modules/messaging/index.js';
import { BOARD_OPERATIONS } from '../modules/board/index.js';
import { NEWS_OPERATIONS } from '../modules/news/index.js';
import { APPRAISAL_OPERATIONS } from '../modules/appraisal/index.js';
import { SETS_OPERATIONS } from '../modules/sets/index.js';
import { LOANS_OPERATIONS } from '../modules/loans/index.js';
import { AGREEMENTS_OPERATIONS } from '../modules/agreements/index.js';
import { ACHIEVEMENTS_OPERATIONS } from '../modules/achievements/index.js';
import { CHALLENGES_OPERATIONS } from '../modules/challenges/index.js';
import { VALUATION_OPERATIONS } from '../modules/valuation/index.js';
import { WISHLIST_OPERATIONS } from '../modules/wishlist/index.js';
import { TRADING_OPERATIONS } from '../modules/trading/index.js';
import { MODERATION_OPERATIONS } from '../modules/moderation/index.js';
import { NOTIFICATIONS_OPERATIONS } from '../modules/notifications/index.js';
import { SOCIAL_OPERATIONS } from '../modules/social/index.js';
import { MEDIA_OPERATIONS } from '../modules/media/index.js';
import { METADATA_OPERATIONS } from '../modules/metadata/index.js';
import { TYPE_SYSTEM_OPERATIONS } from '../modules/type-system/index.js';
import type { ApiOperation } from './api-operation.js';
import { buildOpenApiDocument } from './openapi-document.js';

/** Todas las operaciones de la API. Al añadir un módulo con endpoints, añádelo aquí. */
export const API_OPERATIONS: readonly ApiOperation[] = [
  ...HEALTH_OPERATIONS,
  ...IDENTITY_OPERATIONS,
  ...TYPE_SYSTEM_OPERATIONS,
  ...COLLECTIONS_OPERATIONS,
  ...ITEMS_OPERATIONS,
  ...CATALOG_OPERATIONS,
  ...METADATA_OPERATIONS,
  ...MEDIA_OPERATIONS,
  ...IMPORT_EXPORT_OPERATIONS,
  ...BARCODES_OPERATIONS,
  ...PROFILES_OPERATIONS,
  ...SHOWCASE_OPERATIONS,
  ...SHARE_OPERATIONS,
  ...ACTIVITY_OPERATIONS,
  ...SOCIAL_OPERATIONS,
  ...NOTIFICATIONS_OPERATIONS,
  ...MESSAGING_OPERATIONS,
  ...TRADING_OPERATIONS,
  ...BOARD_OPERATIONS,
  ...NEWS_OPERATIONS,
  ...WISHLIST_OPERATIONS,
  ...LOANS_OPERATIONS,
  ...AGREEMENTS_OPERATIONS,
  ...SETS_OPERATIONS,
  ...ACHIEVEMENTS_OPERATIONS,
  ...CHALLENGES_OPERATIONS,
  ...VALUATION_OPERATIONS,
  ...APPRAISAL_OPERATIONS,
  ...MODERATION_OPERATIONS,
];

export const buildApiDocument = (): Record<string, unknown> =>
  buildOpenApiDocument(API_OPERATIONS, { title: 'Gestocolecciones API', version: '1.0.0' }, [
    { name: 'CurrentUser', schema: currentUserSchema },
  ]);
