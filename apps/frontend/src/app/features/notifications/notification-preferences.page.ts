import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { firstValueFrom } from 'rxjs';
import {
  NotificationPreferencesApi,
  type NotificationPreferences,
} from '../../data-access/notifications/notification-preferences-api.service';

/** Preferencias de correo de los avisos (`/notifications/preferences`). Todo empieza apagado. */
@Component({
  selector: 'app-notification-preferences-page',
  imports: [FormsModule, RouterLink, TranslocoPipe, ButtonModule, MessageModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <h1 class="page-title">{{ 'notifications.preferences.title' | transloco }}</h1>
      <p class="page-intro">{{ 'notifications.preferences.intro' | transloco }}</p>
      <a routerLink="/notifications">{{ 'notifications.preferences.back' | transloco }}</a>

      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }
      @if (saved()) {
        <p-message severity="success" role="status">{{
          'notifications.preferences.saved' | transloco
        }}</p-message>
      }

      @if (preferences(); as current) {
        <form class="form" (ngSubmit)="save()">
          <label class="check">
            <input
              type="checkbox"
              name="emailNewFollower"
              [ngModel]="current.emailNewFollower"
              (ngModelChange)="change({ emailNewFollower: $event })"
            />
            {{ 'notifications.preferences.newFollower' | transloco }}
          </label>
          <label class="check">
            <input
              type="checkbox"
              name="emailNewComment"
              [ngModel]="current.emailNewComment"
              (ngModelChange)="change({ emailNewComment: $event })"
            />
            {{ 'notifications.preferences.newComment' | transloco }}
          </label>
          <p-button
            type="submit"
            [label]="'notifications.preferences.save' | transloco"
            [loading]="sending()"
          />
        </form>
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      max-width: 40rem;
      margin-inline: auto;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .page-intro {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      align-items: flex-start;
    }
    .check {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
    }
  `,
})
export class NotificationPreferencesPage {
  private readonly api = inject(NotificationPreferencesApi);

  protected readonly preferences = signal<NotificationPreferences | null>(null);
  protected readonly sending = signal(false);
  protected readonly saved = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.preferences.set(await firstValueFrom(this.api.get()));
    } catch {
      this.errorKey.set('notifications.preferences.load_failed');
    }
  }

  protected change(change: Partial<NotificationPreferences>): void {
    this.saved.set(false);
    this.preferences.update((current) => (current ? { ...current, ...change } : current));
  }

  protected async save(): Promise<void> {
    const current = this.preferences();
    if (!current) return;
    this.sending.set(true);
    this.errorKey.set(null);
    try {
      this.preferences.set(await firstValueFrom(this.api.save(current)));
      this.saved.set(true);
    } catch {
      this.errorKey.set('notifications.preferences.save_failed');
    } finally {
      this.sending.set(false);
    }
  }
}
