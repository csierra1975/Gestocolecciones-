import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import type { ApiError } from '../../core/http/api-error';
import {
  ProfilesApi,
  type FollowDirection,
  type ProfileSummaryPage,
} from '../../data-access/profiles/profiles-api.service';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { profileErrorKey, toApiError } from './profile-feedback';
import { BackLinkComponent } from '../../shared/ui/back-link.component';

type Person = ProfileSummaryPage['items'][number];

/** Seguidores o seguidos de un perfil (`/u/:handle/followers` y `/u/:handle/following`). */
@Component({
  selector: 'app-follow-list-page',
  imports: [
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    AvatarComponent,
    LoadErrorComponent,
    BackLinkComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <nav [attr.aria-label]="'common.breadcrumb' | transloco">
        <app-back-link
          [link]="['/u', handle()]"
          [label]="'common.backTo' | transloco: { name: '@' + handle() }"
        />
      </nav>
      <h1 class="page-title">{{ 'profile.lists.' + direction() | transloco }}</h1>
      @if (error(); as error) {
        <app-load-error
          [messageKey]="profileErrorKey(error.code)"
          [retryable]="error.code !== 'profile_not_found'"
          (retry)="load()"
        />
      } @else if (people(); as people) {
        @if (people.length === 0) {
          <p class="panel empty">{{ 'profile.lists.empty.' + direction() | transloco }}</p>
        } @else {
          <ul class="people">
            @for (person of people; track person.handle; let i = $index) {
              <li class="person gc-card gc-rise" [style.--i]="i % 30">
                <app-avatar [handle]="person.handle" [name]="person.displayName" size="2.75rem" />
                <a class="person__link" [routerLink]="['/u', person.handle]">
                  <span class="person__name">{{ person.displayName || '@' + person.handle }}</span>
                  @if (person.displayName) {
                    <span class="person__handle">&#64;{{ person.handle }}</span>
                  }
                </a>
              </li>
            }
          </ul>
        }
        @if (loadMoreFailed()) {
          <p-message severity="error">{{ 'errors.network_error' | transloco }}</p-message>
        }
        @if (nextCursor()) {
          <p-button
            icon="pi pi-chevron-down"
            class="load-more"
            [label]="'collections.items.loadMore' | transloco"
            [outlined]="true"
            [loading]="loadingMore()"
            (onClick)="loadMore()"
          />
        }
      } @else {
        <div class="skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
          <p-skeleton height="3.5rem" />
          <p-skeleton height="3.5rem" />
        </div>
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      max-width: var(--gc-page-narrow);
      margin-inline: auto;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .empty {
      margin: 0;
    }
    .people {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .person {
      position: relative;
      display: flex;
      align-items: center;
      gap: 1rem;
      padding: 0.5rem 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
      transition: translate 180ms var(--gc-ease-pop);
    }
    .person:hover,
    .person:focus-within {
      translate: -2px -2px;
    }
    .person__link {
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-height: 44px;
      min-width: 0;
      color: inherit;
      text-decoration: none;
    }
    .person__link::after {
      content: '';
      position: absolute;
      inset: 0;
    }
    /* Al levantarse, el borde se saldría de debajo del ratón y el hover parpadearía. */
    .person:hover .person__link::after {
      inset: -5px;
    }
    .person__name {
      font-weight: 800;
      overflow-wrap: anywhere;
    }
    .person__handle {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .load-more {
      align-self: center;
    }
    .skeleton {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
  `,
})
export class FollowListPage {
  readonly handle = input.required<string>();
  /** Viene de los datos de la ruta. */
  readonly direction = input.required<FollowDirection>();

  private readonly api = inject(ProfilesApi);
  protected readonly people = signal<Person[] | null>(null);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly loadingMore = signal(false);
  protected readonly loadMoreFailed = signal(false);
  protected readonly profileErrorKey = profileErrorKey;

  constructor() {
    effect(() => {
      void this.fetch(this.handle(), this.direction());
    });
  }

  protected load(): void {
    void this.fetch(this.handle(), this.direction());
  }

  private async fetch(handle: string, direction: FollowDirection): Promise<void> {
    this.people.set(null);
    this.error.set(null);
    this.loadMoreFailed.set(false);
    try {
      const page = await firstValueFrom(this.api.follows(handle, direction));
      this.people.set(page.items);
      this.nextCursor.set(page.nextCursor);
    } catch (error) {
      this.error.set(toApiError(error));
    }
  }

  protected async loadMore(): Promise<void> {
    const cursor = this.nextCursor();
    if (!cursor || this.loadingMore()) return;
    this.loadingMore.set(true);
    this.loadMoreFailed.set(false);
    try {
      const page = await firstValueFrom(this.api.follows(this.handle(), this.direction(), cursor));
      this.people.update((current) => [...(current ?? []), ...page.items]);
      this.nextCursor.set(page.nextCursor);
    } catch {
      this.loadMoreFailed.set(true);
    } finally {
      this.loadingMore.set(false);
    }
  }
}
