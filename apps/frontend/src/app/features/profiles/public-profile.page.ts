import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import type { ApiError } from '../../core/http/api-error';
import { injectActiveLang } from '../../core/i18n/active-lang';
import { ProfilesApi, type PublicProfile } from '../../data-access/profiles/profiles-api.service';
import { countryName } from '../../shared/countries';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { toneClass, toneFor } from '../../shared/ui/tone';
import { profileErrorKey, toApiError } from './profile-feedback';

/** Perfil público de un coleccionista (`/u/:handle`), también para visitantes sin cuenta. */
@Component({
  selector: 'app-public-profile-page',
  imports: [TranslocoPipe, SkeletonModule, AvatarComponent, LoadErrorComponent],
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
          </dl>
        </div>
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
    this.error.set(null);
    try {
      this.profile.set(await firstValueFrom(this.api.byHandle(handle)));
    } catch (error) {
      this.error.set(toApiError(error));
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
