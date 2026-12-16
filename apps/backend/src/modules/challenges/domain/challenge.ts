import {
  CHALLENGE_THEME_MAX_LENGTH,
  CHALLENGE_TITLE_MAX_LENGTH,
  type ChallengeEntryKind,
  type ChallengePhase,
} from '@gestocolecciones/contracts';
import { ValidationError, type FieldIssue } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

export interface ChallengeProps {
  readonly id: string;
  readonly title: string;
  readonly theme: string;
  readonly entryKind: ChallengeEntryKind;
  readonly entriesOpenAt: Date;
  readonly votingOpensAt: Date;
  readonly votingClosesAt: Date;
  readonly createdBy: string;
  readonly createdAt: Date;
  /** Cuándo se dieron los resultados (ganadores marcados y avisados), o null. */
  readonly finalizedAt: Date | null;
}

const HOUR_MS = 60 * 60 * 1000;
/** Cada fase dura al menos esto, para que dé tiempo a participar. */
export const MIN_PHASE_MS = HOUR_MS;
/** Y un reto no se alarga más de esto en total. */
export const MAX_CHALLENGE_MS = 120 * 24 * HOUR_MS;

const LINK = /https?:\/\/|www\./i;
const CONTROL = new RegExp(
  // eslint-disable-next-line no-control-regex
  '[\\u0000-\\u0008\\u000B-\\u001F\\u007F\\u200B-\\u200F\\u202A-\\u202E]',
  'g',
);
const clean = (raw: string) => raw.normalize('NFC').replace(CONTROL, '').trim();

/**
 * Un reto con tema y fechas (ADR 060). Su fase la marcan las fechas: antes de abrir está
 * anunciado, después acepta inscripciones, luego votos y al final queda cerrado con resultados.
 * Las fechas no cambian una vez creado, así nadie mueve la meta durante la votación.
 */
export class Challenge {
  private constructor(private readonly props: ChallengeProps) {}

  static create(
    input: Omit<ChallengeProps, 'finalizedAt' | 'createdAt'> & { now: Date },
  ): Result<Challenge, ValidationError> {
    const issues: FieldIssue[] = [];
    const title = clean(input.title);
    const theme = clean(input.theme);
    if (title.length < 3) issues.push({ path: 'title', code: 'too_short' });
    if (title.length > CHALLENGE_TITLE_MAX_LENGTH)
      issues.push({ path: 'title', code: 'text_too_long' });
    if (theme.length > CHALLENGE_THEME_MAX_LENGTH)
      issues.push({ path: 'theme', code: 'text_too_long' });
    for (const [path, text] of [
      ['title', title],
      ['theme', theme],
    ] as const) {
      if (LINK.test(text)) issues.push({ path, code: 'links_not_allowed' });
    }
    const open = input.entriesOpenAt.getTime();
    const voting = input.votingOpensAt.getTime();
    const close = input.votingClosesAt.getTime();
    if (voting - open < MIN_PHASE_MS)
      issues.push({ path: 'votingOpensAt', code: 'phase_too_short' });
    if (close - voting < MIN_PHASE_MS)
      issues.push({ path: 'votingClosesAt', code: 'phase_too_short' });
    if (close - open > MAX_CHALLENGE_MS)
      issues.push({ path: 'votingClosesAt', code: 'challenge_too_long' });
    if (voting <= input.now.getTime()) issues.push({ path: 'votingOpensAt', code: 'in_the_past' });
    if (issues.length > 0) return err(new ValidationError(issues));
    return ok(
      new Challenge({
        id: input.id,
        title,
        theme,
        entryKind: input.entryKind,
        entriesOpenAt: input.entriesOpenAt,
        votingOpensAt: input.votingOpensAt,
        votingClosesAt: input.votingClosesAt,
        createdBy: input.createdBy,
        createdAt: input.now,
        finalizedAt: null,
      }),
    );
  }

  static restore(props: ChallengeProps): Challenge {
    return new Challenge(props);
  }

  get id(): string {
    return this.props.id;
  }

  get entryKind(): ChallengeEntryKind {
    return this.props.entryKind;
  }

  phaseAt(now: Date): ChallengePhase {
    const t = now.getTime();
    if (t < this.props.entriesOpenAt.getTime()) return 'upcoming';
    if (t < this.props.votingOpensAt.getTime()) return 'entries';
    if (t < this.props.votingClosesAt.getTime()) return 'voting';
    return 'closed';
  }

  /** Cerrado y aún sin resultados dados. */
  needsResults(now: Date): boolean {
    return this.phaseAt(now) === 'closed' && this.props.finalizedAt === null;
  }

  finalize(now: Date): Challenge {
    return new Challenge({ ...this.props, finalizedAt: now });
  }

  toProps(): ChallengeProps {
    return this.props;
  }
}

/** Una colección o un ítem inscritos por su dueña. */
export interface ChallengeEntryProps {
  readonly id: string;
  readonly challengeId: string;
  readonly userId: string;
  readonly kind: ChallengeEntryKind;
  readonly targetId: string;
  readonly createdAt: Date;
  readonly winner: boolean;
}

/**
 * Ganadoras: las inscripciones con más votos, todas si empatan. Sin ningún voto no gana nadie.
 */
export function winnersOf(counts: ReadonlyMap<string, number>): string[] {
  const best = Math.max(0, ...counts.values());
  if (best === 0) return [];
  return [...counts.entries()].filter(([, votes]) => votes === best).map(([id]) => id);
}
