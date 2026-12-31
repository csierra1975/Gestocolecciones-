import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import type { AppNotification } from '../../data-access/notifications/notifications-api.service';
import { NotificationsStore } from '../../data-access/notifications/notifications.store';
import { relativeTime } from '../../shared/format/relative-time';
import { AvatarComponent } from '../../shared/ui/avatar.component';

/** Centro de avisos (`/notifications`). El store lo mantiene al día con el flujo SSE. */
@Component({
  selector: 'app-notifications-page',
  imports: [
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    AvatarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header class="page-header">
        <div>
          <h1 class="page-title">{{ 'notifications.title' | transloco }}</h1>
          <p class="page-intro">{{ 'notifications.intro' | transloco }}</p>
          <a pButton severity="contrast" [outlined]="true" routerLink="/notifications/preferences"
            ><i class="pi pi-envelope" aria-hidden="true"></i
            >{{ 'notifications.preferences.link' | transloco }}</a
          >
        </div>
        @if (store.unread() > 0) {
          <p-button
            [label]="'notifications.markAll' | transloco"
            icon="pi pi-check"
            [outlined]="true"
            (onClick)="store.markAllRead()"
          />
        }
      </header>

      @if (store.errorCode()) {
        <p-message severity="error">{{ 'errors.network_error' | transloco }}</p-message>
      }
      @if (store.items(); as items) {
        @if (items.length === 0) {
          <div class="panel empty">
            <p>{{ 'notifications.empty' | transloco }}</p>
          </div>
        } @else {
          <ol class="entries">
            @for (n of items; track n.id; let i = $index) {
              <li
                class="entry gc-card gc-rise"
                [class.entry--unread]="!n.read"
                [class.gc-vivid]="!n.read"
                [style.--i]="i % 20"
              >
                <app-avatar [handle]="n.actor.handle" [name]="n.actor.displayName" size="2.75rem" />
                <div class="entry__body">
                  <p class="entry__headline">
                    @if (n.type === 'loan_overdue') {
                      {{ messageKey(n) | transloco: { title: n.adTitle } }}
                    } @else if (n.type === 'achievement_unlocked') {
                      {{
                        messageKey(n)
                          | transloco
                            : {
                                name: 'achievements.codes.' + n.achievement + '.name' | transloco,
                              }
                      }}
                    } @else {
                      <a class="entry__actor" [routerLink]="['/u', n.actor.handle]">{{
                        n.actor.displayName || '@' + n.actor.handle
                      }}</a>
                      {{ messageKey(n) | transloco }}
                    }
                  </p>
                  <time class="entry__time" [attr.datetime]="n.createdAt">{{
                    when(n.createdAt)
                  }}</time>
                  <div class="entry__actions">
                    <a
                      pButton
                      severity="contrast"
                      [outlined]="true"
                      [routerLink]="link(n)"
                      (click)="store.markRead(n.id)"
                      ><i class="pi pi-eye" aria-hidden="true"></i
                      >{{ 'notifications.open' | transloco }}</a
                    >
                    @if (!n.read) {
                      <p-button
                        icon="pi pi-check"
                        [label]="'notifications.markRead' | transloco"
                        [outlined]="true"
                        (onClick)="store.markRead(n.id)"
                      />
                    }
                  </div>
                </div>
                @if (!n.read) {
                  <span
                    class="entry__dot"
                    role="img"
                    [attr.aria-label]="'notifications.unread' | transloco"
                  ></span>
                }
              </li>
            }
          </ol>
          @if (store.nextCursor()) {
            <p-button
              icon="pi pi-chevron-down"
              class="load-more"
              [label]="'collections.items.loadMore' | transloco"
              [outlined]="true"
              [loading]="store.loadingMore()"
              (onClick)="store.loadMore()"
            />
          }
        }
      } @else if (!store.errorCode()) {
        <div class="skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
          <p-skeleton height="5rem" />
          <p-skeleton height="5rem" />
        </div>
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      max-width: var(--gc-page-medium);
      margin-inline: auto;
    }
    .page-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-end;
      gap: 0.75rem;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .page-intro {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .entries {
      display: flex;
      flex-direction: column;
      gap: 0.875rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .entry {
      display: flex;
      align-items: flex-start;
      gap: 1rem;
      padding: 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
    }
    .entry--unread {
      background: var(--gc-sun);
    }
    .entry__body {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 0.25rem;
      min-width: 0;
    }
    .entry__headline {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .entry__actor {
      font-weight: 800;
    }
    .entry__time {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .entry__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .entry__dot {
      flex: none;
      width: 0.75rem;
      height: 0.75rem;
      margin-top: 0.5rem;
      border: 2px solid var(--gc-ink);
      border-radius: 50%;
      background: var(--gc-coral);
    }
    .empty p {
      margin: 0;
    }
    .load-more {
      align-self: center;
    }
    .skeleton {
      display: flex;
      flex-direction: column;
      gap: 0.875rem;
    }
  `,
})
export class NotificationsPage {
  protected readonly store = inject(NotificationsStore);
  private readonly transloco = inject(TranslocoService);

  protected messageKey(n: AppNotification): string {
    if (n.type === 'new_follower') return 'notifications.new_follower';
    if (n.type === 'wishlist_match') return 'notifications.wishlist_match';
    if (n.type === 'loan_overdue') return 'notifications.loan_overdue';
    if (n.type === 'achievement_unlocked') return 'notifications.achievement_unlocked';
    return n.itemId ? 'notifications.new_comment_item' : 'notifications.new_comment_collection';
  }

  protected link(n: AppNotification): string[] {
    if (n.type === 'wishlist_match') return ['/board'];
    if (n.type === 'loan_overdue') return ['/loans'];
    if (n.type === 'achievement_unlocked') return ['/achievements'];
    if (n.type === 'new_follower' || !n.collectionId) return ['/u', n.actor.handle];
    return n.itemId ? ['/c', n.collectionId, 'items', n.itemId] : ['/c', n.collectionId];
  }

  protected when(iso: string): string {
    return relativeTime(iso, this.transloco.getActiveLang());
  }
}
