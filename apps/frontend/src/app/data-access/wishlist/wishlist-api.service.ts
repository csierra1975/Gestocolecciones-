import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { AddWishRequest } from '../api/generated/models/add-wish-request';
import type { Wish } from '../api/generated/models/wish';
import type { WishList } from '../api/generated/models/wish-list';
import { WishlistService } from '../api/generated/services/wishlist.service';

export type { AddWishRequest, Wish, WishList };
export const WISH_TITLE_MAX_LENGTH = 120;
export const WISH_NOTE_MAX_LENGTH = 300;

/** Lista de deseos sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class WishlistApi {
  private readonly wishlist = inject(WishlistService);

  list(): Observable<WishList> {
    return this.wishlist.listWishes();
  }

  add(body: AddWishRequest): Observable<Wish> {
    return this.wishlist.addWish({ body });
  }

  remove(id: string): Observable<void> {
    return this.wishlist.removeWish({ id });
  }
}
