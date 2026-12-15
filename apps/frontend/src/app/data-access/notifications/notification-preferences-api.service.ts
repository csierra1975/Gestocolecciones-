import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { NotificationPreferences } from '../api/generated/models/notification-preferences';
import { NotificationsService } from '../api/generated/services/notifications.service';

export type { NotificationPreferences };

/** Preferencias de correo de los avisos sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class NotificationPreferencesApi {
  private readonly notifications = inject(NotificationsService);

  get(): Observable<NotificationPreferences> {
    return this.notifications.getNotificationPreferences();
  }

  save(body: NotificationPreferences): Observable<NotificationPreferences> {
    return this.notifications.updateNotificationPreferences({ body });
  }
}
