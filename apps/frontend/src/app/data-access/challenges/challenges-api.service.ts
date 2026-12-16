import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type { ChallengeDetail } from '../api/generated/models/challenge-detail';
import type { ChallengeSummary } from '../api/generated/models/challenge-summary';
import type { CreateChallengeRequest } from '../api/generated/models/create-challenge-request';
import type { MyChallengeParticipation } from '../api/generated/models/my-challenge-participation';
import { ChallengesService } from '../api/generated/services/challenges.service';

export type { ChallengeDetail, ChallengeSummary, CreateChallengeRequest, MyChallengeParticipation };
export type ChallengeEntry = ChallengeDetail['entries'][number];
export type ChallengePhase = ChallengeSummary['phase'];
export type ChallengeEntryKind = ChallengeSummary['entryKind'];
export const CHALLENGE_ENTRY_KINDS: readonly ChallengeEntryKind[] = ['collection', 'item'];
export const CHALLENGE_TITLE_MAX_LENGTH = 100;
export const CHALLENGE_THEME_MAX_LENGTH = 1000;

/** Retos y eventos sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class ChallengesApi {
  private readonly challenges = inject(ChallengesService);

  list(): Observable<ChallengeSummary[]> {
    return this.challenges.listChallenges().pipe(map((list) => list.items));
  }

  get(id: string): Observable<ChallengeDetail> {
    return this.challenges.getChallenge({ id });
  }

  create(body: CreateChallengeRequest): Observable<ChallengeSummary> {
    return this.challenges.createChallenge({ body });
  }

  mine(id: string): Observable<MyChallengeParticipation> {
    return this.challenges.getMyChallengeParticipation({ id });
  }

  enter(id: string, targetId: string): Observable<{ id: string }> {
    return this.challenges.enterChallenge({ id, body: { targetId } });
  }

  vote(id: string, entryId: string): Observable<void> {
    return this.challenges.voteInChallenge({ id, body: { entryId } });
  }
}
