import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { NotificationPage } from '../api/generated/models/notification-page';
import { NotificationsService } from '../api/generated/services/notifications.service';

export type { NotificationPage };
export type AppNotification = NotificationPage['items'][number];
export const NOTIFICATIONS_PAGE_SIZE = 20;

/** Avisos de la persona autenticada sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class NotificationsApi {
  private readonly notifications = inject(NotificationsService);

  page(cursor?: string): Observable<NotificationPage> {
    return this.notifications.listNotifications({
      limit: NOTIFICATIONS_PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });
  }

  markRead(id: string): Observable<void> {
    return this.notifications.markNotificationRead({ id });
  }

  markAllRead(): Observable<void> {
    return this.notifications.markAllNotificationsRead();
  }
}
