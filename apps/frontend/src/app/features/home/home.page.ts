import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../../core/auth/session.store';
import { ActivityApi, type ActivityEntry } from '../../data-access/activity/activity-api.service';
import { BoardApi, type Ad } from '../../data-access/board/board-api.service';
import {
  ChallengesApi,
  type ChallengeSummary,
} from '../../data-access/challenges/challenges-api.service';
import { NewsApi, type NewsEntry } from '../../data-access/news/news-api.service';
import { relativeTime } from '../../shared/format/relative-time';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { toneClass, toneFor } from '../../shared/ui/tone';

const NEWS_SHOWN = 6;
const ACTIVITY_SHOWN = 4;
const ADS_SHOWN = 3;

/**
 * Portada de la comunidad, también sin sesión: noticias y novedades en el centro; reto en curso
 * y tablón a un lado. Un bloque sin contenido no se enseña.
 */
@Component({
  selector: 'app-home-page',
  imports: [RouterLink, TranslocoPipe, ButtonModule, SkeletonModule, LoadErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="home">
      <header class="hero tone tone--sky">
        <h1 class="hero__title">{{ 'home.title' | transloco }}</h1>
        <p class="hero__intro">{{ 'home.intro' | transloco }}</p>
        <div class="hero__actions">
          @if (session.isAuthenticated()) {
            <a pButton routerLink="/collections"
              ><i class="pi pi-th-large" aria-hidden="true"></i>{{ 'home.mine' | transloco }}</a
            >
          } @else {
            <a pButton routerLink="/auth/register"
              ><i class="pi pi-user-plus" aria-hidden="true"></i>{{ 'home.start' | transloco }}</a
            >
          }
          <a pButton severity="contrast" [outlined]="true" routerLink="/portal"
            ><i class="pi pi-compass" aria-hidden="true"></i>{{ 'home.explore' | transloco }}</a
          >
        </div>
      </header>

      @if (failed()) {
        <app-load-error messageKey="home.loadFailed" (retry)="load()" />
      }

      @if (loading()) {
        <div class="skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
          <p-skeleton height="8rem" />
          <p-skeleton height="8rem" />
        </div>
      } @else if (empty()) {
        <p class="panel">{{ 'home.empty' | transloco }}</p>
      } @else {
        <div class="columns" [class.columns--single]="!hasSide()">
          <div class="column">
            @if (news().length > 0) {
              <section aria-labelledby="home-news">
                <div class="block__head">
                  <h2 id="home-news">{{ 'home.news' | transloco }}</h2>
                  <a pButton severity="contrast" [outlined]="true" routerLink="/news"
                    ><i class="pi pi-arrow-right" aria-hidden="true"></i
                    >{{ 'home.allNews' | transloco }}</a
                  >
                </div>
                <ul class="news">
                  @for (item of news(); track item.id; let i = $index) {
                    <li class="card gc-card gc-rise" [style.--i]="i">
                      <h3 class="card__title">
                        <a [href]="item.url" target="_blank" rel="noopener noreferrer">{{
                          item.title
                        }}</a>
                      </h3>
                      @if (item.summary) {
                        <p>{{ item.summary }}</p>
                      }
                      <p class="meta">
                        {{ item.source.name }} ·
                        @if (item.author) {
                          {{ item.author }} ·
                        }
                        <time [attr.datetime]="item.publishedAt">{{ when(item.publishedAt) }}</time>
                      </p>
                    </li>
                  }
                </ul>
              </section>
            }
            @if (activity().length > 0) {
              <section aria-labelledby="home-recent">
                <div class="block__head">
                  <h2 id="home-recent">{{ 'home.recent' | transloco }}</h2>
                  <a pButton severity="contrast" [outlined]="true" routerLink="/portal"
                    ><i class="pi pi-arrow-right" aria-hidden="true"></i
                    >{{ 'home.allRecent' | transloco }}</a
                  >
                </div>
                <ul class="recent">
                  @for (entry of activity(); track entry.id) {
                    <li [class]="'card ' + tone(entry.collection.id)">
                      <a class="card__title" [routerLink]="['/c', entry.collection.id]">{{
                        entry.collection.name
                      }}</a>
                      <p class="meta">
                        {{ entry.actor.displayName || '@' + entry.actor.handle }} ·
                        {{ when(entry.occurredAt) }}
                      </p>
                    </li>
                  }
                </ul>
              </section>
            }
          </div>
          @if (hasSide()) {
            <aside class="column">
              @if (challenge(); as c) {
                <section class="card tone tone--sun" aria-labelledby="home-challenge">
                  <h2 id="home-challenge">{{ 'home.challenge' | transloco }}</h2>
                  <a class="card__title" [routerLink]="['/challenges', c.id]">{{ c.title }}</a>
                  <p class="meta">
                    {{ 'challenges.until.' + c.phase | transloco: { date: deadline(c) } }} ·
                    {{ 'challenges.entryCount' | transloco: { count: c.entryCount } }}
                  </p>
                  <a
                    class="block__more"
                    pButton
                    severity="contrast"
                    [outlined]="true"
                    routerLink="/challenges"
                    ><i class="pi pi-arrow-right" aria-hidden="true"></i
                    >{{ 'home.allChallenges' | transloco }}</a
                  >
                </section>
              }
              @if (ads().length > 0) {
                <section class="card" aria-labelledby="home-board">
                  <h2 id="home-board">{{ 'home.board' | transloco }}</h2>
                  <ul class="ads">
                    @for (ad of ads(); track ad.id) {
                      <li>
                        <strong>{{ ad.title }}</strong>
                        <span class="meta">
                          {{ 'board.type.' + ad.type | transloco }} · {{ when(ad.createdAt) }}
                        </span>
                      </li>
                    }
                  </ul>
                  <a
                    class="block__more"
                    pButton
                    severity="contrast"
                    [outlined]="true"
                    routerLink="/board"
                    ><i class="pi pi-arrow-right" aria-hidden="true"></i
                    >{{ 'home.allAds' | transloco }}</a
                  >
                </section>
              }
            </aside>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .home,
    .column,
    .skeleton {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
      min-width: 0;
    }
    .hero {
      padding: 1.5rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-card);
      background: var(--gc-sky-tint);
      box-shadow: var(--gc-shadow-pop-lg);
    }
    .hero__title {
      margin: 0 0 0.75rem;
      font-size: clamp(1.75rem, 5vw, 2.5rem);
    }
    .hero__intro {
      max-width: 38rem;
      margin: 0 0 1rem;
    }
    .hero__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
    }
    .columns {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1.25rem;
      align-items: start;
    }
    @media (min-width: 64rem) {
      .columns:not(.columns--single) {
        grid-template-columns: minmax(0, 1fr) 21rem;
      }
    }
    .block__more {
      align-self: flex-start;
    }
    .block__head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
    }
    h2 {
      margin: 0;
      font-size: 1.375rem;
    }
    a:not([pButton]) {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
    }
    .news,
    .recent,
    .ads {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
      gap: 0.875rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .ads {
      grid-template-columns: minmax(0, 1fr);
    }
    .ads li {
      display: flex;
      flex-direction: column;
    }
    .card {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
      overflow-wrap: anywhere;
    }
    .card.tone {
      background: var(--tone-tint, var(--gc-sun-tint));
    }
    /* El bermellón de los enlaces no llega a 4,5:1 sobre los tintes. */
    .card.tone a {
      color: inherit;
    }
    .card p,
    .card h3 {
      margin: 0;
    }
    .card__title {
      font-weight: 800;
      font-size: 1.0625rem;
    }
    .meta {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
  `,
})
export class HomePage {
  protected readonly session = inject(SessionStore);
  private readonly newsApi = inject(NewsApi);
  private readonly activityApi = inject(ActivityApi);
  private readonly challengesApi = inject(ChallengesApi);
  private readonly boardApi = inject(BoardApi);
  private readonly transloco = inject(TranslocoService);

  protected readonly news = signal<NewsEntry[]>([]);
  protected readonly activity = signal<ActivityEntry[]>([]);
  protected readonly challenge = signal<ChallengeSummary | null>(null);
  protected readonly ads = signal<Ad[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly hasSide = computed(() => this.challenge() !== null || this.ads().length > 0);
  protected readonly empty = computed(
    () => !this.failed() && this.news().length + this.activity().length === 0 && !this.hasSide(),
  );

  constructor() {
    void this.load();
  }

  protected tone(id: string): string {
    return toneClass(toneFor(id));
  }

  protected when(iso: string): string {
    return relativeTime(iso, this.transloco.getActiveLang());
  }

  protected deadline(c: ChallengeSummary): string {
    const iso = c.phase === 'entries' ? c.votingOpensAt : c.votingClosesAt;
    const date = c.phase === 'upcoming' ? c.entriesOpenAt : iso;
    return new Intl.DateTimeFormat(this.transloco.getActiveLang(), { dateStyle: 'long' }).format(
      new Date(date),
    );
  }

  /** Cada bloque se carga por su cuenta: si uno falla, los demás se ven igual. */
  protected async load(): Promise<void> {
    this.failed.set(false);
    const block = async (work: () => Promise<void>) => {
      try {
        await work();
      } catch {
        this.failed.set(true);
      }
    };
    await Promise.all([
      block(async () => {
        const page = await firstValueFrom(this.newsApi.list());
        this.news.set(page.items.slice(0, NEWS_SHOWN));
      }),
      block(async () => {
        const page = await firstValueFrom(this.activityApi.page('portal'));
        this.activity.set(page.items.slice(0, ACTIVITY_SHOWN));
      }),
      block(async () => {
        const list = await firstValueFrom(this.challengesApi.list());
        const running = list.find((c) => c.phase === 'entries' || c.phase === 'voting');
        this.challenge.set(running ?? list.find((c) => c.phase === 'upcoming') ?? null);
      }),
      block(async () => {
        const page = await firstValueFrom(this.boardApi.ads({}));
        this.ads.set(page.items.slice(0, ADS_SHOWN));
      }),
    ]);
    this.loading.set(false);
  }
}
