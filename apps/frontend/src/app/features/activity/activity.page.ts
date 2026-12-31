import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../../core/auth/session.store';
import { ApiError } from '../../core/http/api-error';
import {
  ActivityApi,
  type ActivityEntry,
  type ActivitySource,
} from '../../data-access/activity/activity-api.service';
import { relativeTime } from '../../shared/format/relative-time';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';

const ERROR_CODES = new Set(['network_error', 'internal_error', 'too_many_requests']);
const errorKey = (error: unknown): string => {
  const code = error instanceof ApiError ? error.code : 'unexpected_error';
  return `errors.${ERROR_CODES.has(code) ? code : 'unexpected_error'}`;
};

/** Portal de novedades (`/portal`) y feed de quien sigues (`/feed`): la misma lista, otra fuente. */
@Component({
  selector: 'app-activity-page',
  imports: [
    RouterLink,
    RouterLinkActive,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    AvatarComponent,
    LoadErrorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header class="page-header">
        <h1 class="page-title">{{ 'activity.' + source() + '.title' | transloco }}</h1>
        <p class="page-intro">{{ 'activity.' + source() + '.intro' | transloco }}</p>
        @if (session.isAuthenticated()) {
          <nav class="tabs" [attr.aria-label]="'activity.tabs' | transloco">
            <a
              class="tab"
              routerLink="/portal"
              routerLinkActive="tab--active"
              ariaCurrentWhenActive="page"
              >{{ 'activity.portal.tab' | transloco }}</a
            >
            <a
              class="tab"
              routerLink="/feed"
              routerLinkActive="tab--active"
              ariaCurrentWhenActive="page"
              >{{ 'activity.feed.tab' | transloco }}</a
            >
          </nav>
        }
      </header>

      @if (errorKey(); as key) {
        <app-load-error [messageKey]="key" (retry)="load()" />
      } @else if (entries(); as entries) {
        @if (entries.length === 0) {
          <div class="panel empty">
            <p>{{ 'activity.' + source() + '.empty' | transloco }}</p>
            @if (source() === 'feed') {
              <a routerLink="/portal">{{ 'activity.feed.discover' | transloco }}</a>
            }
          </div>
        } @else {
          <ol class="entries">
            @for (entry of entries; track entry.id; let i = $index) {
              <li class="entry gc-rise" [style.--i]="i % 20">
                <app-avatar
                  [handle]="entry.actor.handle"
                  [name]="entry.actor.displayName"
                  size="2.75rem"
                />
                <div class="entry__body">
                  <p class="entry__headline">
                    <a class="entry__actor" [routerLink]="['/u', entry.actor.handle]">{{
                      entry.actor.displayName || '@' + entry.actor.handle
                    }}</a>
                    {{ headlineKey(entry) | transloco: { count: entry.itemCount } }}
                    <a class="entry__collection" [routerLink]="['/c', entry.collection.id]">{{
                      entry.collection.name
                    }}</a>
                  </p>
                  <time class="entry__time" [attr.datetime]="entry.occurredAt">{{
                    when(entry.occurredAt)
                  }}</time>
                  @if (entry.items.length > 0) {
                    <ul class="entry__items">
                      @for (item of entry.items; track item.id) {
                        <li>
                          <a [routerLink]="['/c', entry.collection.id, 'items', item.id]">{{
                            item.title
                          }}</a>
                        </li>
                      }
                      @if (entry.itemCount > entry.items.length) {
                        <li>
                          <a [routerLink]="['/c', entry.collection.id]">{{
                            'activity.entry.more'
                              | transloco: { count: entry.itemCount - entry.items.length }
                          }}</a>
                        </li>
                      }
                    </ul>
                  }
                </div>
              </li>
            }
          </ol>
        }
        @if (loadMoreFailed()) {
          <p-message severity="error">{{ 'errors.network_error' | transloco }}</p-message>
        }
        @if (nextCursor()) {
          <p-button
            class="load-more"
            [label]="'collections.items.loadMore' | transloco"
            [outlined]="true"
            [loading]="loadingMore()"
            (onClick)="loadMore()"
          />
        }
      } @else {
        <div class="skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
          <p-skeleton height="5rem" />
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
      max-width: 44rem;
      margin-inline: auto;
    }
    .page-header {
      display: flex;
      flex-direction: column;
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
    .tabs {
      display: flex;
      gap: 0.5rem;
    }
    .tab {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding-inline: 1rem;
      border: var(--gc-outline);
      border-radius: 999px;
      background: var(--gc-card);
      color: inherit;
      font-weight: 700;
      text-decoration: none;
    }
    .tab--active {
      color: var(--gc-on-color);
      background: var(--gc-sun);
      box-shadow: var(--gc-shadow-pop);
    }
    .empty {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .empty p {
      margin: 0;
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
    .entry__body {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      min-width: 0;
    }
    .entry__headline {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .entry__actor,
    .entry__collection {
      font-weight: 800;
    }
    .entry__time {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .entry__items {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin: 0.5rem 0 0;
      padding: 0;
      list-style: none;
    }
    .entry__items a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding-inline: 0.75rem;
      border: var(--gc-outline);
      border-radius: 999px;
      color: inherit;
      text-decoration: none;
    }
    .entry__items a:hover,
    .entry__items a:focus-visible {
      color: var(--gc-on-color);
      background: var(--gc-sky);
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
export class ActivityPage {
  /** Viene de los datos de la ruta. */
  readonly source = input.required<ActivitySource>();

  protected readonly session = inject(SessionStore);
  private readonly api = inject(ActivityApi);
  private readonly transloco = inject(TranslocoService);
  protected readonly entries = signal<ActivityEntry[] | null>(null);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly loadingMore = signal(false);
  protected readonly loadMoreFailed = signal(false);

  constructor() {
    effect(() => {
      void this.fetch(this.source());
    });
  }

  protected headlineKey(entry: ActivityEntry): string {
    const one = entry.type === 'item_added' && entry.itemCount === 1 ? '_one' : '';
    return `activity.entry.${entry.type}${one}`;
  }

  protected when(iso: string): string {
    return relativeTime(iso, this.transloco.getActiveLang());
  }

  protected load(): void {
    void this.fetch(this.source());
  }

  private async fetch(source: ActivitySource): Promise<void> {
    this.entries.set(null);
    this.errorKey.set(null);
    this.loadMoreFailed.set(false);
    try {
      const page = await firstValueFrom(this.api.page(source));
      this.entries.set(page.items);
      this.nextCursor.set(page.nextCursor);
    } catch (error) {
      this.errorKey.set(errorKey(error));
    }
  }

  protected async loadMore(): Promise<void> {
    const cursor = this.nextCursor();
    if (!cursor || this.loadingMore()) return;
    this.loadingMore.set(true);
    this.loadMoreFailed.set(false);
    try {
      const page = await firstValueFrom(this.api.page(this.source(), cursor));
      this.entries.update((current) => [...(current ?? []), ...page.items]);
      this.nextCursor.set(page.nextCursor);
    } catch {
      this.loadMoreFailed.set(true);
    } finally {
      this.loadingMore.set(false);
    }
  }
}
