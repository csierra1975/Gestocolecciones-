import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post } from '@nestjs/common';
import {
  createChallengeRequestSchema,
  enterChallengeRequestSchema,
  voteChallengeRequestSchema,
  type ChallengeDetail,
  type ChallengeList,
  type ChallengeSummary,
  type CreateChallengeRequest,
  type EnterChallengeRequest,
  type MyChallengeParticipation,
  type VoteChallengeRequest,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  Public,
  Roles,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import {
  CreateChallenge,
  EnterChallenge,
  GetChallenge,
  GetMyParticipation,
  ListChallenges,
  VoteInChallenge,
  type ChallengeSummaryView,
} from '../application/challenge-use-cases.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';

const challengeIdPipe = new UuidParamPipe('challenge_not_found');

const toSummary = ({ challenge, phase, entryCount }: ChallengeSummaryView): ChallengeSummary => {
  const p = challenge.toProps();
  return {
    id: p.id,
    title: p.title,
    theme: p.theme,
    entryKind: p.entryKind,
    phase,
    entriesOpenAt: p.entriesOpenAt.toISOString(),
    votingOpensAt: p.votingOpensAt.toISOString(),
    votingClosesAt: p.votingClosesAt.toISOString(),
    entryCount,
  };
};

/** Retos y eventos: se ven sin cuenta; participar pide sesión y crearlos, moderación. */
@Controller('challenges')
export class ChallengesController {
  constructor(
    @Inject(CreateChallenge) private readonly create: CreateChallenge,
    @Inject(ListChallenges) private readonly list: ListChallenges,
    @Inject(GetChallenge) private readonly get: GetChallenge,
    @Inject(GetMyParticipation) private readonly participation: GetMyParticipation,
    @Inject(EnterChallenge) private readonly enter: EnterChallenge,
    @Inject(VoteInChallenge) private readonly vote: VoteInChallenge,
  ) {}

  @Public()
  @Get()
  async challenges(): Promise<ChallengeList> {
    return { items: (await this.list.execute()).map(toSummary) };
  }

  @Roles('moderator', 'admin')
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createChallenge(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createChallengeRequestSchema)) body: CreateChallengeRequest,
  ): Promise<ChallengeSummary> {
    const view = unwrapOrThrow(
      await this.create.execute({
        userId: user.userId,
        title: body.title,
        theme: body.theme,
        entryKind: body.entryKind,
        entriesOpenAt: new Date(body.entriesOpenAt),
        votingOpensAt: new Date(body.votingOpensAt),
        votingClosesAt: new Date(body.votingClosesAt),
      }),
    );
    return toSummary(view);
  }

  @Public()
  @Get(':id')
  async challenge(@Param('id', challengeIdPipe) id: string): Promise<ChallengeDetail> {
    const view = unwrapOrThrow(await this.get.execute({ challengeId: id }));
    return {
      ...toSummary(view),
      entries: view.entries.map((e) => ({
        id: e.entry.id,
        kind: e.entry.kind,
        collectionId: e.target.collectionId,
        itemId: e.entry.kind === 'item' ? e.target.id : null,
        title: e.target.title,
        owner: { handle: e.owner.handle, displayName: e.owner.displayName },
        votes: e.votes,
        winner: e.winner,
      })),
    };
  }

  @Get(':id/me')
  async mine(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', challengeIdPipe) id: string,
  ): Promise<MyChallengeParticipation> {
    return unwrapOrThrow(
      await this.participation.execute({ userId: user.userId, challengeId: id }),
    );
  }

  @Post(':id/entries')
  @RateLimit({ name: 'challenge-entry', by: 'user', limit: 20, windowSeconds: 3600 })
  @HttpCode(HttpStatus.CREATED)
  async enterChallenge(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', challengeIdPipe) id: string,
    @Body(new ZodValidationPipe(enterChallengeRequestSchema)) body: EnterChallengeRequest,
  ): Promise<{ id: string }> {
    const entry = unwrapOrThrow(
      await this.enter.execute({ userId: user.userId, challengeId: id, targetId: body.targetId }),
    );
    return { id: entry.id };
  }

  @Post(':id/votes')
  @RateLimit({ name: 'challenge-vote', by: 'user', limit: 60, windowSeconds: 60 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async voteFor(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', challengeIdPipe) id: string,
    @Body(new ZodValidationPipe(voteChallengeRequestSchema)) body: VoteChallengeRequest,
  ): Promise<void> {
    unwrapOrThrow(
      await this.vote.execute({ userId: user.userId, challengeId: id, entryId: body.entryId }),
    );
  }
}
