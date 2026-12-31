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
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import type { ApiError } from '../../core/http/api-error';
import { SessionStore } from '../../core/auth/session.store';
import { injectActiveLang } from '../../core/i18n/active-lang';
import { ModerationApi } from '../../data-access/moderation/moderation-api.service';
import { Reporting } from '../../data-access/moderation/reporting.service';
import { TradingApi, type Reputation } from '../../data-access/trading/trading-api.service';
import { ReputationComponent } from '../../shared/ui/reputation.component';
import { AchievementBadgesComponent } from '../../shared/ui/achievement-badges.component';
import {
  AchievementsApi,
  type PublicAchievement,
} from '../../data-access/achievements/achievements-api.service';
import { ProfilesApi, type PublicProfile } from '../../data-access/profiles/profiles-api.service';
import {
  ShowcaseApi,
  type PublicCollectionList,
} from '../../data-access/showcase/showcase-api.service';
import { countryName } from '../../shared/countries';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { ReportButtonComponent } from '../../shared/ui/report-button.component';
import { toneClass, toneFor } from '../../shared/ui/tone';
import { profileErrorKey, toApiError } from './profile-feedback';

/** Perfil público de un coleccionista (`/u/:handle`), también para visitantes sin cuenta. */
@Component({
  selector: 'app-public-profile-page',
  imports: [
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    AvatarComponent,
    LoadErrorComponent,
    ReportButtonComponent,
    ReputationComponent,
    AchievementBadgesComponent,
  ],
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
          <div class="follow">
            @switch (viewer()) {
              @case ('self') {
                <a pButton severity="contrast" [outlined]="true" routerLink="/account/profile"
                  ><i class="pi pi-pencil" aria-hidden="true"></i
                  >{{ 'profile.editOwn' | transloco }}</a
                >
              }
              @case ('other') {
                <a
                  pButton
                  severity="contrast"
                  [outlined]="true"
                  routerLink="/messages"
                  [queryParams]="{ to: profile.handle }"
                  ><i class="pi pi-envelope" aria-hidden="true"></i
                  >{{ 'profile.message' | transloco }}</a
                >
                <app-report-button
                  kind="user"
                  [target]="profile.handle"
                  [submit]="reporting.report"
                  label="moderation.report.user"
                />
                <p-button
                  icon="pi pi-ban"
                  severity="contrast"
                  [outlined]="true"
                  [label]="(blocked() ? 'moderation.unblock' : 'moderation.block') | transloco"
                  [attr.aria-pressed]="blocked()"
                  [loading]="blockBusy()"
                  (onClick)="toggleBlock()"
                />
                <p-button
                  data-icon
                  [icon]="following() ? 'pi pi-user-minus' : 'pi pi-user-plus'"
                  severity="contrast"
                  [outlined]="following()"
                  [label]="(following() ? 'profile.unfollow' : 'profile.follow') | transloco"
                  [attr.aria-pressed]="following()"
                  [loading]="followBusy()"
                  (onClick)="toggleFollow()"
                />
              }
              @case ('anonymous') {
                <a
                  pButton
                  severity="contrast"
                  routerLink="/auth/login"
                  [queryParams]="{ returnUrl: '/u/' + profile.handle }"
                  ><i class="pi pi-sign-in" aria-hidden="true"></i
                  >{{ 'profile.signInToFollow' | transloco }}</a
                >
              }
            }
          </div>
        </header>
        <div aria-live="polite">
          @if (followError(); as code) {
            <p-message severity="warn">
              {{ followErrorKey(code) | transloco }}
              @if (code === 'profile_required') {
                <a pButton severity="contrast" [outlined]="true" routerLink="/account/profile"
                  ><i class="pi pi-user-plus" aria-hidden="true"></i
                  >{{ 'profile.createOwn' | transloco }}</a
                >
              }
            </p-message>
          }
        </div>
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
            <div>
              <dt>{{ 'profile.followers' | transloco }}</dt>
              <dd>
                <a [routerLink]="['/u', profile.handle, 'followers']">{{ profile.followers }}</a>
              </dd>
            </div>
            <div>
              <dt>{{ 'profile.following' | transloco }}</dt>
              <dd>
                <a [routerLink]="['/u', profile.handle, 'following']">{{ profile.following }}</a>
              </dd>
            </div>
            @if (reputation(); as rep) {
              <div>
                <dt>{{ 'trading.reputation.title' | transloco }}</dt>
                <dd><app-reputation [reputation]="rep" /></dd>
              </div>
            }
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
        @if (badges().length > 0) {
          <section class="badges" aria-labelledby="profile-badges">
            <h2 id="profile-badges" class="section-title">
              {{ 'achievements.profileTitle' | transloco }}
            </h2>
            <app-achievement-badges [badges]="badges()" />
          </section>
        }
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
      max-width: var(--gc-page-medium);
      margin-inline: auto;
    }
    .profile-hero {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }
    .follow {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      position: relative;
      z-index: 1;
    }
    .facts dd a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      min-width: 44px;
      color: inherit;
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
    /* Al levantarse, el borde se saldría de debajo del ratón y el hover parpadearía. */
    .collection-card:hover .collection-card__link::after {
      inset: -5px;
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
  private readonly trading = inject(TradingApi);
  protected readonly reputation = signal<Reputation | null>(null);
  private readonly achievementsApi = inject(AchievementsApi);
  protected readonly badges = signal<PublicAchievement[]>([]);
  private readonly session = inject(SessionStore);
  /** Quién mira: sin cuenta, la propia persona u otra con cuenta. */
  protected readonly viewer = signal<'unknown' | 'anonymous' | 'self' | 'other'>('unknown');
  protected readonly following = signal(false);
  protected readonly blocked = signal(false);
  protected readonly blockBusy = signal(false);
  protected readonly reporting = inject(Reporting);
  private readonly moderation = inject(ModerationApi);
  protected readonly followBusy = signal(false);
  protected readonly followError = signal<string | null>(null);
  protected readonly followErrorKey = (code: string): string =>
    code === 'profile_required' ? 'profile.followNeedsProfile' : profileErrorKey(code);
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
    effect(() => {
      const status = this.session.status();
      const handle = this.handle();
      if (status === 'unknown') return;
      void this.loadViewer(handle, status === 'authenticated');
    });
  }

  /** Decide qué botón ver: seguir, editar el perfil propio o entrar para seguir. */
  private async loadViewer(handle: string, signedIn: boolean): Promise<void> {
    this.followError.set(null);
    if (!signedIn) {
      this.viewer.set('anonymous');
      return;
    }
    this.viewer.set('unknown');
    const mine = await firstValueFrom(this.api.mine()).catch(() => null);
    if (mine && mine.handle === handle.replace(/^@/, '').toLowerCase()) {
      this.viewer.set('self');
      return;
    }
    try {
      const status = await firstValueFrom(this.api.followStatus(handle));
      this.following.set(status.following);
      this.blocked.set(
        await firstValueFrom(this.moderation.blockStatus(handle)).then(
          (block) => block.blocked,
          () => false,
        ),
      );
      this.viewer.set('other');
    } catch {
      // Si no se puede saber, no se ofrece el botón.
      this.viewer.set('unknown');
    }
  }

  protected async toggleBlock(): Promise<void> {
    const profile = this.profile();
    if (!profile || this.blockBusy()) return;
    const block = !this.blocked();
    this.blockBusy.set(true);
    this.followError.set(null);
    try {
      await firstValueFrom(
        block ? this.moderation.block(profile.handle) : this.moderation.unblock(profile.handle),
      );
      this.blocked.set(block);
    } catch (error) {
      this.followError.set(toApiError(error).code);
    } finally {
      this.blockBusy.set(false);
    }
  }

  protected async toggleFollow(): Promise<void> {
    const profile = this.profile();
    if (!profile || this.followBusy()) return;
    const follow = !this.following();
    this.followBusy.set(true);
    this.followError.set(null);
    try {
      await firstValueFrom(
        follow ? this.api.follow(profile.handle) : this.api.unfollow(profile.handle),
      );
      this.following.set(follow);
      this.profile.set({ ...profile, followers: profile.followers + (follow ? 1 : -1) });
    } catch (error) {
      this.followError.set(toApiError(error).code);
    } finally {
      this.followBusy.set(false);
    }
  }

  protected async load(handle: string): Promise<void> {
    this.profile.set(null);
    this.collections.set(null);
    this.reputation.set(null);
    this.badges.set([]);
    this.error.set(null);
    try {
      this.profile.set(await firstValueFrom(this.api.byHandle(handle)));
    } catch (error) {
      this.error.set(toApiError(error));
      return;
    }
    // La reputación es un extra: sin ella el perfil se ve igual.
    void firstValueFrom(this.trading.reputation(handle)).then(
      (reputation) => this.reputation.set(reputation),
      () => this.reputation.set(null),
    );
    // Las insignias también son un extra.
    void firstValueFrom(this.achievementsApi.ofProfile(handle)).then(
      (badges) => this.badges.set(badges),
      () => this.badges.set([]),
    );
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
