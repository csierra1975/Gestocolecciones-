import { computed, inject } from '@angular/core';
import {
  MAX_PHOTOS_PER_ITEM,
  PHOTO_ACCEPTED_TYPES,
  PHOTO_MAX_BYTES,
} from '@gestocolecciones/contracts';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { PhotosApi, type Photo } from '../../data-access/media/photos-api.service';
import { reducePhoto } from '../../shared/ui/reduce-photo';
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

/** Lado mayor al que se reduce una foto que no cabe: el mismo que guarda el servidor (ADR 031). */
const UPLOAD_MAX_SIDE = 2048;

/** Problema de un fichero antes de subirlo (el servidor lo vuelve a comprobar todo). */
export function photoFileProblem(file: Blob): string | null {
  if (!ACCEPTED.includes(file.type)) return 'photos.errors.unsupported_type';
  if (file.size > PHOTO_MAX_BYTES) return 'photos.errors.too_large';
  return null;
}

/**
 * Las fotos de un móvil pueden pasar del límite o venir en otro formato: en ese caso se
 * reducen en el dispositivo. Si no hace falta, o no se puede, se queda el fichero original.
 */
async function fitForUpload(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || photoFileProblem(file) === null) return file;
  const reduced = await reducePhoto(file, { maxSide: UPLOAD_MAX_SIDE, maxBytes: PHOTO_MAX_BYTES });
  return reduced ?? file;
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

    /** Devuelve false si el fichero no vale y no se ha llegado a mandar. */
    async function uploadOne(original: File): Promise<boolean> {
      const target = ids();
      if (!target) return false;
      patchState(store, { uploading: store.uploading() + 1 });
      try {
        const file = await fitForUpload(original);
        const problem = photoFileProblem(file);
        if (problem) {
          patchState(store, { errorKey: problem });
          return false;
        }
        const photo = await firstValueFrom(api.upload(target.collectionId, target.itemId, file));
        patchState(store, { photos: [...store.photos(), photo] });
      } catch (error) {
        patchState(store, { errorKey: uploadErrorKey(error) });
      } finally {
        patchState(store, { uploading: store.uploading() - 1 });
      }
      return true;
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
        let room = MAX_PHOTOS_PER_ITEM - store.photos().length - store.uploading();
        // En orden, para que la galería quede como se eligieron.
        for (const file of files) {
          if (room <= 0) {
            patchState(store, { errorKey: 'photos.errors.too_many_photos' });
            return;
          }
          if (await uploadOne(file)) room -= 1;
        }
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
