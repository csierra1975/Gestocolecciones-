import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import type { ApiError } from '../../core/http/api-error';
import {
  ProfilesApi,
  type Profile,
  type UpdateProfileRequest,
} from '../../data-access/profiles/profiles-api.service';
import { toApiError } from './profile-feedback';

interface ProfileEditState {
  status: 'loading' | 'ready' | 'error';
  /** null si aún no tiene perfil (se crea al guardar). */
  profile: Profile | null;
  loadError: ApiError | null;
  saving: boolean;
  saveError: ApiError | null;
  saved: boolean;
}

const initialState: ProfileEditState = {
  status: 'loading',
  profile: null,
  loadError: null,
  saving: false,
  saveError: null,
  saved: false,
};

/** Perfil público propio: cargar (o empezar uno) y guardar. */
export const ProfileEditStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(ProfilesApi)) => ({
    async load(): Promise<void> {
      patchState(store, { status: 'loading', loadError: null });
      try {
        patchState(store, { status: 'ready', profile: await firstValueFrom(api.mine()) });
      } catch (error) {
        const apiError = toApiError(error);
        // Sin perfil todavía: se ofrece el formulario vacío.
        if (apiError.code === 'profile_not_found') {
          patchState(store, { status: 'ready', profile: null });
        } else {
          patchState(store, { status: 'error', loadError: apiError });
        }
      }
    },
    async save(body: UpdateProfileRequest): Promise<Profile | null> {
      patchState(store, { saving: true, saveError: null, saved: false });
      try {
        const profile = await firstValueFrom(api.save(body));
        patchState(store, { profile, saved: true });
        return profile;
      } catch (error) {
        patchState(store, { saveError: toApiError(error) });
        return null;
      } finally {
        patchState(store, { saving: false });
      }
    },
  })),
);
