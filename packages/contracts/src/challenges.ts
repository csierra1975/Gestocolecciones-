import * as z from 'zod';
import { profileSummarySchema } from './profiles.js';

export const CHALLENGE_TITLE_MAX_LENGTH = 100;
export const CHALLENGE_THEME_MAX_LENGTH = 1000;

/** Qué se inscribe en un reto: una colección pública o un ítem público. */
export const challengeEntryKindSchema = z.enum(['collection', 'item']);
export type ChallengeEntryKind = z.infer<typeof challengeEntryKindSchema>;

/**
 * Fases de un reto (ADR 060), que marcan sus fechas: anunciado, inscripción, votación y
 * cerrado (con resultados).
 */
export const challengePhaseSchema = z.enum(['upcoming', 'entries', 'voting', 'closed']);
export type ChallengePhase = z.infer<typeof challengePhaseSchema>;

/** POST /challenges (moderación): un reto con su tema y las fechas de cada fase. */
export const createChallengeRequestSchema = z.strictObject({
  title: z.string().max(CHALLENGE_TITLE_MAX_LENGTH * 2),
  theme: z.string().max(CHALLENGE_THEME_MAX_LENGTH * 2),
  entryKind: challengeEntryKindSchema,
  entriesOpenAt: z.iso.datetime(),
  votingOpensAt: z.iso.datetime(),
  votingClosesAt: z.iso.datetime(),
});
export type CreateChallengeRequest = z.infer<typeof createChallengeRequestSchema>;

export const challengeSummarySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  theme: z.string(),
  entryKind: challengeEntryKindSchema,
  phase: challengePhaseSchema,
  entriesOpenAt: z.iso.datetime(),
  votingOpensAt: z.iso.datetime(),
  votingClosesAt: z.iso.datetime(),
  entryCount: z.number().int(),
});
export type ChallengeSummary = z.infer<typeof challengeSummarySchema>;

/** GET /challenges */
export const challengeListSchema = z.object({ items: z.array(challengeSummarySchema) });
export type ChallengeList = z.infer<typeof challengeListSchema>;

/** Una inscripción, tal como se ve en público. */
export const challengeEntrySchema = z.object({
  id: z.uuid(),
  kind: challengeEntryKindSchema,
  /** La colección inscrita o la del ítem inscrito, para enlazarla. */
  collectionId: z.uuid(),
  /** El ítem inscrito, o null si se inscribió una colección. */
  itemId: z.uuid().nullable(),
  title: z.string(),
  owner: profileSummarySchema,
  /** Votos recibidos: solo con el reto cerrado, para no arrastrar la votación. */
  votes: z.number().int().nullable(),
  winner: z.boolean(),
});
export type ChallengeEntry = z.infer<typeof challengeEntrySchema>;

/** GET /challenges/{id}: el reto y sus inscripciones que siguen siendo públicas. */
export const challengeDetailSchema = challengeSummarySchema.extend({
  entries: z.array(challengeEntrySchema),
});
export type ChallengeDetail = z.infer<typeof challengeDetailSchema>;

/** POST /challenges/{id}/entries: inscribe una colección o un ítem propios y públicos. */
export const enterChallengeRequestSchema = z.strictObject({ targetId: z.uuid() });
export type EnterChallengeRequest = z.infer<typeof enterChallengeRequestSchema>;

/** POST /challenges/{id}/votes: un voto por persona y reto, nunca a lo propio. */
export const voteChallengeRequestSchema = z.strictObject({ entryId: z.uuid() });
export type VoteChallengeRequest = z.infer<typeof voteChallengeRequestSchema>;

/** GET /challenges/{id}/me: mi inscripción y mi voto en un reto. */
export const myChallengeParticipationSchema = z.object({
  entryId: z.uuid().nullable(),
  votedEntryId: z.uuid().nullable(),
});
export type MyChallengeParticipation = z.infer<typeof myChallengeParticipationSchema>;
