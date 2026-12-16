import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * Retos, inscripciones y votos (ADR 060). Las claves foráneas a `users` se declaran solo en la
 * migración: el esquema no importa tablas de otros módulos. Lo inscrito no lleva clave foránea:
 * si se borra o deja de ser público, la inscripción deja de enseñarse al leer.
 */
export const challenges = pgTable(
  'challenges',
  {
    id: uuid('id').primaryKey(),
    title: text('title').notNull(),
    theme: text('theme').notNull(),
    entryKind: text('entry_kind').notNull(),
    entriesOpenAt: timestamp('entries_open_at', { withTimezone: true }).notNull(),
    votingOpensAt: timestamp('voting_opens_at', { withTimezone: true }).notNull(),
    votingClosesAt: timestamp('voting_closes_at', { withTimezone: true }).notNull(),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    finalizedAt: timestamp('finalized_at', { withTimezone: true }),
  },
  (table) => [
    check('challenges_entry_kind_check', sql`${table.entryKind} in ('collection', 'item')`),
    check(
      'challenges_dates_check',
      sql`${table.entriesOpenAt} < ${table.votingOpensAt} and ${table.votingOpensAt} < ${table.votingClosesAt}`,
    ),
    index('challenges_open_idx').on(table.entriesOpenAt, table.id),
    index('challenges_pending_idx')
      .on(table.votingClosesAt)
      .where(sql`${table.finalizedAt} is null`),
  ],
);

export const challengeEntries = pgTable(
  'challenge_entries',
  {
    id: uuid('id').primaryKey(),
    challengeId: uuid('challenge_id')
      .notNull()
      .references(() => challenges.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull(),
    kind: text('kind').notNull(),
    targetId: uuid('target_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    winner: boolean('winner').notNull().default(false),
  },
  (table) => [
    check('challenge_entries_kind_check', sql`${table.kind} in ('collection', 'item')`),
    // Una inscripción por persona y reto, y cada cosa una sola vez.
    uniqueIndex('challenge_entries_user_unique').on(table.challengeId, table.userId),
    uniqueIndex('challenge_entries_target_unique').on(
      table.challengeId,
      table.kind,
      table.targetId,
    ),
    index('challenge_entries_winner_idx')
      .on(table.userId)
      .where(sql`${table.winner}`),
  ],
);

export const challengeVotes = pgTable(
  'challenge_votes',
  {
    challengeId: uuid('challenge_id')
      .notNull()
      .references(() => challenges.id, { onDelete: 'cascade' }),
    voterId: uuid('voter_id').notNull(),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => challengeEntries.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    // Un voto por persona y reto.
    primaryKey({ columns: [table.challengeId, table.voterId] }),
    index('challenge_votes_entry_idx').on(table.entryId),
  ],
);

export type ChallengeRow = typeof challenges.$inferSelect;
export type ChallengeEntryRow = typeof challengeEntries.$inferSelect;
