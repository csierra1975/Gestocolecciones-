import type {
  Profile as ProfileDto,
  PublicProfile as PublicProfileDto,
} from '@gestocolecciones/contracts';
import type { Profile } from '../domain/profile.js';

/**
 * Vista pública del perfil. Se construye campo a campo (no con un spread) para que un dato
 * nuevo del perfil no salga al público sin decidirlo aquí.
 */
export function toPublicProfileDto(profile: Profile): PublicProfileDto {
  const props = profile.toProps();
  return {
    handle: props.handle,
    displayName: props.displayName,
    bio: props.bio,
    country: props.country,
    memberSince: props.createdAt.toISOString(),
  };
}

export function toProfileDto(profile: Profile): ProfileDto {
  return {
    ...toPublicProfileDto(profile),
    updatedAt: profile.toProps().updatedAt.toISOString(),
  };
}
