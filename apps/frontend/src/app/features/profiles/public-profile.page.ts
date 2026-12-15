import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import type { ApiError } from '../../core/http/api-error';
import { injectActiveLang } from '../../core/i18n/active-lang';
import { ProfilesApi, type PublicProfile } from '../../data-access/profiles/profiles-api.service';
import {
  ShowcaseApi,
  type PublicCollectionList,
} from '../../data-access/showcase/showcase-api.service';
import { countryName } from '../../shared/countries';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { toneClass, toneFor } from '../../shared/ui/tone';
import { profileErrorKey, toApiError } from './profile-feedback';

/** Perfil público de un coleccionista (`/u/:handle`), también para visitantes sin cuenta. */
@Component({
  selector: 'app-public-profile-page',
  imports: [RouterLink, TranslocoPipe, SkeletonModule, AvatarComponent, LoadErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      @if (profile(); as profile) {
        <header [class]="'tone-hero gc-rise profile-hero ' + tone()">
          <div class="profile-hero__who">
            <app-avatar [handle]="profile.handle" [name]="profile.displayName" size="5rem" />
            <div>
              <h1 class="page-title">{{ profile.displayName || '@' + profile.handle }}</h1>
              @if (profile.displayName) {
                <p class="handle">&#64;{{ profile.handle }}</p>
              }
            </div>
          </div>
        </header>
        <div class="panel details">
          @if (profile.bio) {
            <p class="bio">{{ profile.bio }}</p>
          }
          <dl class="facts">
            @if (profile.country) {
              <div>
                <dt>{{ 'profile.fields.country' | transloco }}</dt>
                <dd>{{ country(profile.country) }}</dd>
              </div>
            }
            <div>
              <dt>{{ 'profile.memberSince' | transloco }}</dt>
              <dd>{{ since(profile.memberSince) }}</dd>
            </div>
            @if (collections(); as list) {
              <div>
                <dt>{{ 'profile.publicCollections' | transloco }}</dt>
                <dd>{{ list.totals.collections }}</dd>
              </div>
              <div>
                <dt>{{ 'profile.publicItems' | transloco }}</dt>
                <dd>{{ list.totals.items }}</dd>
              </div>
            }
          </dl>
        </div>
        @if (collections(); as list) {
          <section class="collections" aria-labelledby="profile-collections">
            <h2 id="profile-collections" class="section-title">
              {{ 'profile.collectionsTitle' | transloco }}
            </h2>
            @if (list.items.length === 0) {
              <p class="panel empty">{{ 'profile.noPublicCollections' | transloco }}</p>
            } @else {
              <ul class="collection-grid">
                @for (collection of list.items; track collection.id; let i = $index) {
                  <li [class]="'collection-card gc-rise ' + toneOf(collection.id)" [style.--i]="i">
                    <a class="collection-card__link" [routerLink]="['/c', collection.id]">{{
                      collection.name
                    }}</a>
                    @if (collection.description) {
                      <p class="collection-card__description">{{ collection.description }}</p>
                    }
                    <span class="collection-card__count">{{
                      'showcase.itemCount' | transloco: { count: collection.itemCount }
                    }}</span>
                  </li>
                }
              </ul>
            }
          </section>
        }
      } @else if (error(); as error) {
        <app-load-error
          [messageKey]="profileErrorKey(error.code)"
          [retryable]="error.code !== 'profile_not_found'"
          (retry)="load(handle())"
        />
      } @else {
        <div class="skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
          <p-skeleton height="8rem" />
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
      max-width: 56rem;
      margin-inline: auto;
    }
    .profile-hero__who {
      display: flex;
      align-items: center;
      gap: 1.25rem;
      min-width: 0;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
      overflow-wrap: anywhere;
    }
    .handle {
      margin: 0.25rem 0 0;
      font-weight: 700;
    }
    .details {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .bio {
      margin: 0;
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
    .facts {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem 2.5rem;
      margin: 0;
    }
    .facts dt {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .facts dd {
      margin: 0;
      font-weight: 700;
    }
    .section-title {
      margin: 0 0 1rem;
      font-size: 1.5rem;
    }
    .empty {
      margin: 0;
    }
    .collection-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .collection-card {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 1rem 1.25rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--tone-tint);
      box-shadow: var(--gc-shadow-pop);
      transition: translate 180ms var(--gc-ease-pop);
    }
    .collection-card:hover,
    .collection-card:focus-within {
      translate: -2px -2px;
    }
    .collection-card__link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      font-family: var(--gc-font-display);
      font-size: 1.25rem;
      font-weight: 800;
      color: inherit;
      text-decoration: none;
      overflow-wrap: anywhere;
    }
    .collection-card__link::after {
      content: '';
      position: absolute;
      inset: 0;
    }
    .collection-card__description {
      margin: 0;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }
    .collection-card__count {
      font-weight: 700;
    }
    .skeleton {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
  `,
})
export class PublicProfilePage {
  readonly handle = input.required<string>();

  private readonly api = inject(ProfilesApi);
  private readonly showcase = inject(ShowcaseApi);
  protected readonly collections = signal<PublicCollectionList | null>(null);
  protected readonly toneOf = (id: string): string => toneClass(toneFor(id));
  private readonly lang = injectActiveLang();
  protected readonly profile = signal<PublicProfile | null>(null);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly profileErrorKey = profileErrorKey;
  protected readonly tone = computed(() => {
    const profile = this.profile();
    return profile ? toneClass(toneFor(profile.handle)) : '';
  });

  constructor() {
    effect(() => {
      void this.load(this.handle());
    });
  }

  protected async load(handle: string): Promise<void> {
    this.profile.set(null);
    this.collections.set(null);
    this.error.set(null);
    try {
      this.profile.set(await firstValueFrom(this.api.byHandle(handle)));
    } catch (error) {
      this.error.set(toApiError(error));
      return;
    }
    // Las colecciones son un extra: si fallan, el perfil se sigue viendo.
    try {
      this.collections.set(await firstValueFrom(this.showcase.profileCollections(handle)));
    } catch {
      this.collections.set(null);
    }
  }

  protected country(code: string): string {
    return countryName(code, this.lang());
  }

  protected since(iso: string): string {
    return new Intl.DateTimeFormat(this.lang(), { month: 'long', year: 'numeric' }).format(
      new Date(iso),
    );
  }
}
