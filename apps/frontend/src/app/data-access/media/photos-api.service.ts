import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type { Photo } from '../api/generated/models/photo';
import { PhotosService } from '../api/generated/services/photos.service';

export type { Photo };

/** Fotos de un ítem sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class PhotosApi {
  private readonly photos = inject(PhotosService);

  list(collectionId: string, itemId: string): Observable<Photo[]> {
    return this.photos.listItemPhotos({ collectionId, itemId }).pipe(map((list) => list.items));
  }

  /** Manda el fichero tal cual; el servidor decide el tipo por su firma y lo reprocesa. */
  upload(collectionId: string, itemId: string, file: Blob): Observable<Photo> {
    return this.photos.uploadItemPhoto({ collectionId, itemId, body: file });
  }

  remove(collectionId: string, itemId: string, photoId: string): Observable<void> {
    return this.photos.deleteItemPhoto({ collectionId, itemId, photoId });
  }
}
