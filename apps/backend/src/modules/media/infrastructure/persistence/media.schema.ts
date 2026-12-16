import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Fotos de los ítems. La clave foránea a `items` (ON DELETE SET NULL) se declara en la
 * migración: el esquema no importa tablas de otro módulo. Al borrar el ítem, la foto queda
 * con `item_id` a null hasta que la purga borra el fichero y la fila.
 */
export const itemPhotos = pgTable(
  'item_photos',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    collectionId: uuid('collection_id').notNull(),
    itemId: uuid('item_id'),
    storageKey: text('storage_key').notNull().unique('item_photos_storage_key_unique'),
    contentType: text('content_type').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    component: text('component'),
    defects: text('defects')
      .array()
      .notNull()
      .default(sql`'{}'`),
  },
  (table) => [
    index('item_photos_item_idx').on(table.itemId, table.createdAt),
    index('item_photos_orphans_idx')
      .on(table.createdAt)
      .where(sql`${table.itemId} is null`),
    check('item_photos_size_check', sql`${table.sizeBytes} > 0`),
  ],
);

export type ItemPhotoRow = typeof itemPhotos.$inferSelect;
