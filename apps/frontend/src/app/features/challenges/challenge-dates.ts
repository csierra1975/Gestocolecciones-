import type { ChallengeSummary } from '../../data-access/challenges/challenges-api.service';

/** La fecha que importa en cada fase: cuándo empieza o cuándo acaba lo que está en marcha. */
export function phaseDate(challenge: ChallengeSummary): string {
  switch (challenge.phase) {
    case 'upcoming':
      return challenge.entriesOpenAt;
    case 'entries':
      return challenge.votingOpensAt;
    default:
      return challenge.votingClosesAt;
  }
}

export const PHASE_SEVERITY = {
  upcoming: 'secondary',
  entries: 'info',
  voting: 'warn',
  closed: 'success',
} as const;
