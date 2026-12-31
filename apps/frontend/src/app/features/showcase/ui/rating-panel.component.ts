import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { MessageModule } from 'primeng/message';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../../../core/auth/session.store';
import { ApiError } from '../../../core/http/api-error';
import {
  MIN_VOTES_TO_SHOW,
  SocialApi,
  type RatingDimension,
  type RatingSummary,
  type SocialTargetKind,
} from '../../../data-access/social/social-api.service';
import { ButtonModule } from 'primeng/button';

type Row = RatingSummary['dimensions'][number];

const STARS = [1, 2, 3, 4, 5] as const;

function errorKey(error: unknown): string {
  if (error instanceof ApiError && error.code === 'cannot_rate_own') return 'social.ratings.own';
  if (error instanceof ApiError && error.code === 'interaction_not_allowed') {
    return 'errors.interaction_not_allowed';
  }
  if (error instanceof ApiError && error.code === 'too_many_requests') {
    return 'errors.too_many_requests';
  }
  return 'errors.unexpected_error';
}

/** Valoraciones por dimensión: mediana pública con 3 votos o más, y el voto de cada cual. */
@Component({
  selector: 'app-rating-panel',
  imports: [RouterLink, TranslocoPipe, MessageModule, ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="ratings" [attr.aria-label]="'social.ratings.title' | transloco">
      <h2 class="section-title">{{ 'social.ratings.title' | transloco }}</h2>
      @if (error(); as key) {
        <p-message severity="error">{{ key | transloco }}</p-message>
      }
      @if (rows(); as rows) {
        <ul class="rows">
          @for (row of rows; track row.dimension) {
            <li class="row gc-card">
              <div class="row__head">
                <span class="row__name" [id]="'rating-' + row.dimension">{{
                  'social.ratings.dimensions.' + row.dimension | transloco
                }}</span>
                <span class="row__summary">
                  @if (row.median !== null) {
                    {{
                      'social.ratings.median' | transloco: { median: row.median, votes: row.votes }
                    }}
                  } @else {
                    {{ 'social.ratings.missing' | transloco: { votes: row.votes, min: min } }}
                  }
                </span>
              </div>
              @if (session.isAuthenticated()) {
                <div
                  class="stars"
                  role="radiogroup"
                  [attr.aria-labelledby]="'rating-' + row.dimension"
                >
                  @for (star of stars; track star) {
                    <button
                      type="button"
                      class="star"
                      role="radio"
                      [class.star--on]="(mine()[row.dimension] ?? 0) >= star"
                      [attr.aria-checked]="mine()[row.dimension] === star"
                      [attr.aria-label]="'social.ratings.stars' | transloco: { count: star }"
                      [disabled]="busy()"
                      (click)="vote(row.dimension, star)"
                    >
                      <i class="pi pi-star-fill" aria-hidden="true"></i>
                    </button>
                  }
                  @if (mine()[row.dimension]) {
                    <button
                      type="button"
                      class="clear"
                      [disabled]="busy()"
                      (click)="clear(row.dimension)"
                    >
                      {{ 'social.ratings.clear' | transloco }}
                    </button>
                  }
                </div>
              }
            </li>
          }
        </ul>
        @if (!session.isAuthenticated()) {
          <a
            class="login"
            pButton
            severity="contrast"
            [outlined]="true"
            routerLink="/auth/login"
            [queryParams]="{ returnUrl: router.url }"
            ><i class="pi pi-sign-in" aria-hidden="true"></i
            >{{ 'social.ratings.login' | transloco }}</a
          >
        }
      }
    </section>
  `,
  styles: `
    .ratings {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .section-title {
      margin: 0.5rem 0 0;
      font-size: 1.5rem;
    }
    .login {
      align-self: flex-start;
    }
    .rows {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      padding: 0.5rem 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
    }
    .row__head {
      display: flex;
      flex-direction: column;
    }
    .row__name {
      font-weight: 800;
    }
    .row__summary {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .stars {
      display: flex;
      align-items: center;
      gap: 0.125rem;
    }
    .star {
      min-width: 44px;
      min-height: 44px;
      border: 0;
      background: none;
      color: var(--p-text-muted-color);
      font-size: 1.25rem;
      cursor: pointer;
    }
    .star--on {
      color: var(--gc-sun-ink, #b45309);
    }
    .star:focus-visible,
    .clear:focus-visible {
      outline: 3px solid var(--p-primary-color);
      outline-offset: 2px;
    }
    .clear {
      min-height: 44px;
      padding-inline: 0.5rem;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      font-weight: 800;
      cursor: pointer;
    }
  `,
})
export class RatingPanelComponent {
  readonly kind = input.required<SocialTargetKind>();
  readonly targetId = input.required<string>();

  protected readonly session = inject(SessionStore);
  protected readonly router = inject(Router);
  private readonly api = inject(SocialApi);

  protected readonly stars = STARS;
  protected readonly min = MIN_VOTES_TO_SHOW;
  protected readonly rows = signal<Row[] | null>(null);
  protected readonly mine = signal<Partial<Record<RatingDimension, number>>>({});
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      void this.loadSummary(this.kind(), this.targetId());
    });
    effect(() => {
      if (this.session.isAuthenticated()) {
        void this.loadMine(this.kind(), this.targetId());
      } else {
        this.mine.set({});
      }
    });
  }

  private async loadSummary(kind: SocialTargetKind, id: string): Promise<void> {
    this.error.set(null);
    try {
      this.rows.set((await firstValueFrom(this.api.ratings(kind, id))).dimensions);
    } catch (error) {
      this.rows.set([]);
      this.error.set(errorKey(error));
    }
  }

  private async loadMine(kind: SocialTargetKind, id: string): Promise<void> {
    try {
      const { ratings } = await firstValueFrom(this.api.myRatings(kind, id));
      this.mine.set(Object.fromEntries(ratings.map((r) => [r.dimension, r.value])));
    } catch {
      this.mine.set({});
    }
  }

  protected vote(dimension: RatingDimension, value: number): Promise<void> {
    return this.change(dimension, () =>
      this.api.rate(this.kind(), this.targetId(), dimension, value),
    );
  }

  protected clear(dimension: RatingDimension): Promise<void> {
    return this.change(dimension, () => this.api.unrate(this.kind(), this.targetId(), dimension));
  }

  private async change(
    dimension: RatingDimension,
    request: () => ReturnType<SocialApi['rate']>,
  ): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(request());
      await Promise.all([
        this.loadSummary(this.kind(), this.targetId()),
        this.loadMine(this.kind(), this.targetId()),
      ]);
    } catch (error) {
      this.error.set(errorKey(error));
    } finally {
      this.busy.set(false);
    }
  }
}
