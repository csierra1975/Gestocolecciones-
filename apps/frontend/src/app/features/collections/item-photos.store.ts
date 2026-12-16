import { computed, inject } from '@angular/core';
import {
  MAX_PHOTOS_PER_ITEM,
  PHOTO_ACCEPTED_TYPES,
  PHOTO_MAX_BYTES,
} from '@gestocolecciones/contracts';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { PhotosApi, type Photo } from '../../data-access/media/photos-api.service';
import { toApiError } from './feedback';

interface ItemPhotosState {
  collectionId: string | null;
  itemId: string | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  photos: Photo[];
  /** Ficheros que se están subiendo ahora. */
  uploading: number;
  /** Clave de traducción del último problema al subir o borrar. */
  errorKey: string | null;
}

const initialState: ItemPhotosState = {
  collectionId: null,
  itemId: null,
  status: 'idle',
  photos: [],
  uploading: 0,
  errorKey: null,
};

const ACCEPTED: readonly string[] = PHOTO_ACCEPTED_TYPES;

/** Problema de un fichero antes de subirlo (el servidor lo vuelve a comprobar todo). */
export function photoFileProblem(file: File): string | null {
  if (!ACCEPTED.includes(file.type)) return 'photos.errors.unsupported_type';
  if (file.size > PHOTO_MAX_BYTES) return 'photos.errors.too_large';
  return null;
}

/** Clave de traducción de un error de la API al subir o borrar una foto. */
function uploadErrorKey(error: unknown): string {
  const apiError = toApiError(error);
  const fileIssue = apiError.problem?.errors?.find((e) => e.path === 'file')?.code;
  const code = fileIssue ?? apiError.code;
  const known = ['unsupported_type', 'too_large', 'invalid_image', 'too_many_photos'];
  if (known.includes(code)) return `photos.errors.${code}`;
  if (code === 'payload_too_large') return 'photos.errors.too_large';
  return 'photos.errors.generic';
}

/** Galería de fotos de un ítem: carga, subida de varias a la vez y borrado. */
export const ItemPhotosStore = signalStore(
  withState(initialState),
  withComputed(({ photos, uploading }) => ({
    full: computed(() => photos().length + uploading() >= MAX_PHOTOS_PER_ITEM),
  })),
  withMethods((store, api = inject(PhotosApi)) => {
    const ids = () => {
      const collectionId = store.collectionId();
      const itemId = store.itemId();
      return collectionId && itemId ? { collectionId, itemId } : null;
    };

    async function uploadOne(file: File): Promise<void> {
      const target = ids();
      if (!target) return;
      patchState(store, { uploading: store.uploading() + 1 });
      try {
        const photo = await firstValueFrom(api.upload(target.collectionId, target.itemId, file));
        patchState(store, { photos: [...store.photos(), photo] });
      } catch (error) {
        patchState(store, { errorKey: uploadErrorKey(error) });
      } finally {
        patchState(store, { uploading: store.uploading() - 1 });
      }
    }

    return {
      async load(collectionId: string, itemId: string): Promise<void> {
        patchState(store, { collectionId, itemId, status: 'loading', errorKey: null });
        try {
          const photos = await firstValueFrom(api.list(collectionId, itemId));
          patchState(store, { status: 'ready', photos });
        } catch {
          patchState(store, { status: 'error' });
        }
      },
      /** Las URLs firmadas caducan: si una imagen deja de cargar, se pide la lista otra vez. */
      async refreshUrls(): Promise<void> {
        const target = ids();
        if (!target) return;
        try {
          const photos = await firstValueFrom(api.list(target.collectionId, target.itemId));
          patchState(store, { photos });
        } catch {
          // Se queda como estaba; la persona puede recargar.
        }
      },
      async upload(files: readonly File[]): Promise<void> {
        patchState(store, { errorKey: null });
        const room = MAX_PHOTOS_PER_ITEM - store.photos().length - store.uploading();
        const valid: File[] = [];
        for (const file of files) {
          const problem = photoFileProblem(file);
          if (problem) patchState(store, { errorKey: problem });
          else valid.push(file);
        }
        if (valid.length > room) patchState(store, { errorKey: 'photos.errors.too_many_photos' });
        // En orden, para que la galería quede como se eligieron.
        for (const file of valid.slice(0, Math.max(room, 0))) await uploadOne(file);
      },
      /** Marca qué componente enseña la foto y qué defectos se ven en ella. */
      async tag(photoId: string, component: string | null, defects: string[]): Promise<boolean> {
        const target = ids();
        if (!target) return false;
        patchState(store, { errorKey: null });
        try {
          const updated = await firstValueFrom(
            api.tag(target.collectionId, target.itemId, photoId, { component, defects }),
          );
          patchState(store, {
            photos: store.photos().map((p) => (p.id === photoId ? updated : p)),
          });
          return true;
        } catch {
          patchState(store, { errorKey: 'photos.errors.tag' });
          return false;
        }
      },
      async remove(photoId: string): Promise<void> {
        const target = ids();
        if (!target) return;
        patchState(store, { errorKey: null });
        try {
          await firstValueFrom(api.remove(target.collectionId, target.itemId, photoId), {
            defaultValue: undefined,
          });
          patchState(store, { photos: store.photos().filter((p) => p.id !== photoId) });
        } catch {
          patchState(store, { errorKey: 'photos.errors.delete' });
        }
      },
    };
  }),
);
