import type {
  CurrentUser,
  MfaChallengeResponse,
  SessionResponse,
} from '@gestocolecciones/contracts';
import type { MfaChallenge } from '../application/mfa-challenge-issuer.js';
import type { SessionTokens, SessionUser } from '../application/session-issuer.js';

export const toCurrentUserDto = (user: SessionUser): CurrentUser => ({
  id: user.id,
  email: user.email,
  role: user.role,
  locale: user.locale,
  emailVerified: user.emailVerified,
});

export const toSessionResponse = (tokens: SessionTokens): SessionResponse => ({
  accessToken: tokens.accessToken,
  tokenType: 'Bearer',
  expiresAt: tokens.accessTokenExpiresAt.toISOString(),
  user: toCurrentUserDto(tokens.user),
});

export const toMfaChallengeResponse = (challenge: MfaChallenge): MfaChallengeResponse => ({
  mfaRequired: true,
  mfaToken: challenge.mfaToken,
  expiresAt: challenge.expiresAt.toISOString(),
});
