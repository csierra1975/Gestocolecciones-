import type { Challenge, ChallengeEntryProps } from '../../domain/challenge.js';

export interface ChallengeVote {
  readonly challengeId: string;
  readonly voterId: string;
  readonly entryId: string;
  readonly createdAt: Date;
}

export interface ChallengeRepository {
  insert(challenge: Challenge): Promise<void>;
  findById(id: string): Promise<Challenge | null>;
  /** Los más recientes primero (por apertura de inscripciones). */
  list(limit: number): Promise<Challenge[]>;
  /** Inscripciones de cada reto. */
  entryCounts(challengeIds: readonly string[]): Promise<ReadonlyMap<string, number>>;
  /**
   * Inscribe si la persona no tiene ya una inscripción en el reto ni lo inscrito está ya dentro.
   * Devuelve si se ha inscrito.
   */
  addEntry(entry: ChallengeEntryProps): Promise<boolean>;
  /** Del más antiguo al más reciente. */
  entries(challengeId: string): Promise<ChallengeEntryProps[]>;
  /** Vota si la persona no había votado en el reto. Devuelve si se ha guardado. */
  addVote(vote: ChallengeVote): Promise<boolean>;
  votedEntry(challengeId: string, voterId: string): Promise<string | null>;
  /** Votos de cada inscripción del reto (las que no tienen ninguno no aparecen). */
  voteCounts(challengeId: string): Promise<ReadonlyMap<string, number>>;
  /** Retos cerrados antes de `now` y sin resultados. */
  pendingResults(now: Date, limit: number): Promise<Challenge[]>;
  /** Marca las ganadoras y da los resultados por dados, todo junto. */
  finalize(challenge: Challenge, winnerEntryIds: readonly string[]): Promise<void>;
  /** En cuántos retos ha ganado una persona. */
  countWins(userId: string): Promise<number>;
}

export const CHALLENGE_REPOSITORY = Symbol('ChallengeRepository');
