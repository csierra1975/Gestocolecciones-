import type { ChallengeEntryKind, ChallengePhase } from '@gestocolecciones/contracts';
import type { BlockChecker } from '../../../shared-kernel/application/ports/block-checker.js';
import type { AdminAudit } from '../../../shared-kernel/application/ports/admin-audit.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { DomainEventPublisher } from '../../../shared-kernel/application/ports/domain-event-publisher.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { ChallengeWon } from '../domain/challenge-events.js';
import { Challenge, winnersOf, type ChallengeEntryProps } from '../domain/challenge.js';
import type { ChallengeRepository } from './ports/challenge-repository.js';
import type {
  ChallengePeople,
  PersonRef,
  PublicTarget,
  PublicTargets,
} from './ports/challenge-sources.js';

/** Retos que se enseñan en la lista. */
export const CHALLENGE_LIST_LIMIT = 50;
/** Retos cerrados que se resuelven en cada pasada. */
export const RESULTS_BATCH = 20;

const challengeNotFound = () => new NotFoundError('challenge_not_found');

export interface ChallengeSummaryView {
  readonly challenge: Challenge;
  readonly phase: ChallengePhase;
  readonly entryCount: number;
}

export interface ChallengeEntryView {
  readonly entry: ChallengeEntryProps;
  readonly target: PublicTarget;
  readonly owner: PersonRef;
  /** Solo con el reto cerrado. */
  readonly votes: number | null;
  readonly winner: boolean;
}

export interface ChallengeDetailView extends ChallengeSummaryView {
  readonly entries: readonly ChallengeEntryView[];
}

/** Crea un reto. Solo administración (lo exige la ruta, ADR 090). */
export class CreateChallenge {
  constructor(
    private readonly challenges: ChallengeRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly audit: AdminAudit,
  ) {}

  async execute(command: {
    userId: string;
    title: string;
    theme: string;
    entryKind: ChallengeEntryKind;
    entriesOpenAt: Date;
    votingOpensAt: Date;
    votingClosesAt: Date;
  }): Promise<Result<ChallengeSummaryView, ValidationError>> {
    const now = this.clock.now();
    const created = Challenge.create({
      id: this.ids.next(),
      title: command.title,
      theme: command.theme,
      entryKind: command.entryKind,
      entriesOpenAt: command.entriesOpenAt,
      votingOpensAt: command.votingOpensAt,
      votingClosesAt: command.votingClosesAt,
      createdBy: command.userId,
      now,
    });
    if (!created.ok) return created;
    await this.challenges.insert(created.value);
    await this.audit.record({
      actorId: command.userId,
      action: 'challenge_created',
      detail: created.value.toProps().title,
    });
    return ok({ challenge: created.value, phase: created.value.phaseAt(now), entryCount: 0 });
  }
}

/** Los retos, del más reciente al más antiguo, con su fase y cuántas inscripciones tienen. */
export class ListChallenges {
  constructor(
    private readonly challenges: ChallengeRepository,
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<ChallengeSummaryView[]> {
    const now = this.clock.now();
    const list = await this.challenges.list(CHALLENGE_LIST_LIMIT);
    const counts = await this.challenges.entryCounts(list.map((c) => c.id));
    return list.map((challenge) => ({
      challenge,
      phase: challenge.phaseAt(now),
      entryCount: counts.get(challenge.id) ?? 0,
    }));
  }
}

/**
 * Un reto con sus inscripciones. La privacidad se resuelve al leer: lo que dejó de ser público o
 * cuya dueña ya no tiene perfil no se enseña. Los votos solo se ven al cerrar.
 */
export class GetChallenge {
  constructor(
    private readonly challenges: ChallengeRepository,
    private readonly targets: PublicTargets,
    private readonly people: ChallengePeople,
    private readonly clock: Clock,
  ) {}

  async execute(query: {
    challengeId: string;
  }): Promise<Result<ChallengeDetailView, NotFoundError>> {
    const challenge = await this.challenges.findById(query.challengeId);
    if (!challenge) return err(challengeNotFound());
    const phase = challenge.phaseAt(this.clock.now());
    const entries = await this.challenges.entries(challenge.id);
    const closed = phase === 'closed';
    const counts = closed
      ? await this.challenges.voteCounts(challenge.id)
      : new Map<string, number>();
    // Hasta que la pasada los marque, las ganadoras se calculan igual que ella lo hará.
    const finalized = challenge.toProps().finalizedAt !== null;
    const computed = new Set(
      closed && !finalized
        ? winnersOf(new Map(entries.map((e) => [e.id, counts.get(e.id) ?? 0])))
        : [],
    );
    const visible = await this.targets.find(entries.map((e) => ({ kind: e.kind, id: e.targetId })));
    const byTarget = new Map(visible.map((t) => [`${t.kind}:${t.id}`, t]));
    const owners = new Map(
      (await this.people.find(entries.map((e) => e.userId))).map((p) => [p.userId, p]),
    );
    const views = entries.flatMap((entry): ChallengeEntryView[] => {
      const target = byTarget.get(`${entry.kind}:${entry.targetId}`);
      const owner = owners.get(entry.userId);
      if (!target || !owner || target.ownerId !== entry.userId) return [];
      return [
        {
          entry,
          target,
          owner,
          votes: closed ? (counts.get(entry.id) ?? 0) : null,
          winner: closed && (finalized ? entry.winner : computed.has(entry.id)),
        },
      ];
    });
    return ok({ challenge, phase, entryCount: entries.length, entries: views });
  }
}

/** Mi inscripción y mi voto en un reto. */
export class GetMyParticipation {
  constructor(private readonly challenges: ChallengeRepository) {}

  async execute(query: {
    userId: string;
    challengeId: string;
  }): Promise<Result<{ entryId: string | null; votedEntryId: string | null }, NotFoundError>> {
    const challenge = await this.challenges.findById(query.challengeId);
    if (!challenge) return err(challengeNotFound());
    const mine = (await this.challenges.entries(challenge.id)).find(
      (e) => e.userId === query.userId,
    );
    return ok({
      entryId: mine?.id ?? null,
      votedEntryId: await this.challenges.votedEntry(challenge.id, query.userId),
    });
  }
}

/** Inscribe una colección o un ítem propios y públicos, mientras el reto acepta inscripciones. */
export class EnterChallenge {
  constructor(
    private readonly challenges: ChallengeRepository,
    private readonly targets: PublicTargets,
    private readonly people: ChallengePeople,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    userId: string;
    challengeId: string;
    targetId: string;
  }): Promise<Result<ChallengeEntryProps, NotFoundError | ConflictError>> {
    const challenge = await this.challenges.findById(command.challengeId);
    if (!challenge) return err(challengeNotFound());
    const now = this.clock.now();
    if (challenge.phaseAt(now) !== 'entries') return err(new ConflictError('challenge_not_open'));
    const [person] = await this.people.find([command.userId]);
    if (!person) return err(new ConflictError('profile_required'));
    const [target] = await this.targets.find([{ kind: challenge.entryKind, id: command.targetId }]);
    // Lo ajeno, lo privado y lo que no existe se responden igual.
    if (target?.ownerId !== command.userId) return err(new NotFoundError('target_not_found'));
    const entry: ChallengeEntryProps = {
      id: this.ids.next(),
      challengeId: challenge.id,
      userId: command.userId,
      kind: challenge.entryKind,
      targetId: target.id,
      createdAt: now,
      winner: false,
    };
    if (!(await this.challenges.addEntry(entry))) return err(new ConflictError('already_entered'));
    return ok(entry);
  }
}

/** Un voto por persona y reto, durante la votación, nunca a lo propio ni entre bloqueados. */
export class VoteInChallenge {
  constructor(
    private readonly challenges: ChallengeRepository,
    private readonly targets: PublicTargets,
    private readonly people: ChallengePeople,
    private readonly blocks: BlockChecker,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    userId: string;
    challengeId: string;
    entryId: string;
  }): Promise<Result<void, NotFoundError | ConflictError | ForbiddenError>> {
    const challenge = await this.challenges.findById(command.challengeId);
    if (!challenge) return err(challengeNotFound());
    const now = this.clock.now();
    if (challenge.phaseAt(now) !== 'voting') return err(new ConflictError('voting_not_open'));
    const [person] = await this.people.find([command.userId]);
    if (!person) return err(new ConflictError('profile_required'));
    const entry = (await this.challenges.entries(challenge.id)).find(
      (e) => e.id === command.entryId,
    );
    const [target] = entry
      ? await this.targets.find([{ kind: entry.kind, id: entry.targetId }])
      : [];
    // Solo se vota lo que se ve: una inscripción que dejó de ser pública es como si no existiera.
    if (!entry || target?.ownerId !== entry.userId)
      return err(new NotFoundError('entry_not_found'));
    if (entry.userId === command.userId) return err(new ForbiddenError('cannot_vote_own'));
    if (await this.blocks.areBlocked(command.userId, entry.userId)) {
      return err(new ForbiddenError('interaction_not_allowed'));
    }
    const saved = await this.challenges.addVote({
      challengeId: challenge.id,
      voterId: command.userId,
      entryId: entry.id,
      createdAt: now,
    });
    return saved ? ok(undefined) : err(new ConflictError('already_voted'));
  }
}

/**
 * Da los resultados de los retos que han cerrado: marca las ganadoras y lo anuncia para que
 * reciban su insignia. Lo lanza una pasada periódica; devuelve cuántos retos ha resuelto.
 */
export class PublishChallengeResults {
  constructor(
    private readonly challenges: ChallengeRepository,
    private readonly events: DomainEventPublisher,
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<number> {
    const now = this.clock.now();
    const due = await this.challenges.pendingResults(now, RESULTS_BATCH);
    for (const challenge of due) {
      const entries = await this.challenges.entries(challenge.id);
      const counts = await this.challenges.voteCounts(challenge.id);
      const winners = winnersOf(new Map(entries.map((e) => [e.id, counts.get(e.id) ?? 0])));
      await this.challenges.finalize(challenge.finalize(now), winners);
      const winnerIds = [
        ...new Set(entries.filter((e) => winners.includes(e.id)).map((e) => e.userId)),
      ];
      if (winnerIds.length === 0) continue;
      const won: ChallengeWon = {
        type: 'ChallengeWon',
        occurredAt: now,
        challengeId: challenge.id,
        winnerIds,
      };
      await this.events.publish([won]);
    }
    return due.length;
  }
}

/** En cuántos retos ha ganado una persona. Lo usa achievements. */
export class CountChallengesWon {
  constructor(private readonly challenges: ChallengeRepository) {}

  execute(query: { userId: string }): Promise<number> {
    return this.challenges.countWins(query.userId);
  }
}
