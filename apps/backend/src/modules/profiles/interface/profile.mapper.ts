import type {
  Profile as ProfileDto,
  ProfileSummary as ProfileSummaryDto,
  PublicProfile as PublicProfileDto,
} from '@gestocolecciones/contracts';
import type { FollowCounts } from '../application/ports/follow-repository.js';
import type { Profile } from '../domain/profile.js';

/**
 * Vista pública del perfil. Se construye campo a campo (no con un spread) para que un dato
 * nuevo del perfil no salga al público sin decidirlo aquí.
 */
export function toPublicProfileDto(profile: Profile, counts: FollowCounts): PublicProfileDto {
  const props = profile.toProps();
  return {
    handle: props.handle,
    displayName: props.displayName,
    bio: props.bio,
    country: props.country,
    memberSince: props.createdAt.toISOString(),
    followers: counts.followers,
    following: counts.following,
  };
}

/** Cara pública mínima, para las listas de seguidores y seguidos. */
export function toProfileSummaryDto(profile: Profile): ProfileSummaryDto {
  const props = profile.toProps();
  return { handle: props.handle, displayName: props.displayName };
}

export function toProfileDto(profile: Profile, counts: FollowCounts): ProfileDto {
  return {
    ...toPublicProfileDto(profile, counts),
    updatedAt: profile.toProps().updatedAt.toISOString(),
  };
}
