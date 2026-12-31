import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { firstValueFrom } from 'rxjs';
import { CollectionsApi } from '../../data-access/collections/collections-api.service';
import type {
  Trade,
  TradeAction,
  TradeStatus,
} from '../../data-access/trading/trading-api.service';
import { TradingStore } from '../../data-access/trading/trading.store';
import { TRADE_REVIEW_COMMENT_MAX_LENGTH } from '../../data-access/trading/trading-api.service';
import { relativeTime } from '../../shared/format/relative-time';

const FILTERS: readonly (TradeStatus | 'all')[] = [
  'all',
  'proposed',
  'accepted',
  'completed',
  'rejected',
  'cancelled',
];

const SEVERITY = {
  proposed: 'info',
  accepted: 'warn',
  completed: 'success',
  rejected: 'danger',
  cancelled: 'secondary',
} as const;

/** Mis intercambios (`/trades`): propuestas enviadas y recibidas, y qué hacer con cada una. */
@Component({
  selector: 'app-trades-page',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    TagModule,
    TextareaModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header>
        <h1 class="page-title">{{ 'trading.title' | transloco }}</h1>
        <p class="page-intro">{{ 'trading.intro' | transloco }}</p>
      </header>
      <nav class="gc-tabs" [attr.aria-label]="'trading.filters' | transloco">
        @for (f of filters; track f) {
          <button
            type="button"
            class="gc-tab"
            [class.gc-tab--active]="(store.status() ?? 'all') === f"
            [attr.aria-pressed]="(store.status() ?? 'all') === f"
            (click)="filter(f)"
          >
            {{ 'trading.status.' + f | transloco }}
          </button>
        }
      </nav>

      @if (store.errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }

      @if (store.trades(); as list) {
        @if (list.length === 0) {
          <p class="panel">{{ 'trading.empty' | transloco }}</p>
        }
        <ol class="entries gc-refreshable" [attr.aria-busy]="store.refreshing()">
          @for (t of list; track t.id) {
            <li class="entry gc-card">
              <p class="entry__head">
                <strong>{{
                  'trading.role.' + t.role | transloco: { handle: t.with.handle }
                }}</strong>
                <p-tag
                  [severity]="severity(t.status)"
                  [value]="'trading.status.' + t.status | transloco"
                />
                <time [attr.datetime]="t.updatedAt">{{ when(t.updatedAt) }}</time>
              </p>
              <p class="entry__swap">
                {{ 'trading.swap' | transloco: { give: gives(t), get: gets(t) } }}
              </p>
              @if (t.message) {
                <blockquote class="entry__message">{{ t.message }}</blockquote>
              }
              @if (t.status === 'accepted') {
                <p class="entry__confirm">
                  {{
                    'trading.confirmation'
                      | transloco: { me: t.confirmedByMe ? 1 : 0, them: t.confirmedByThem ? 1 : 0 }
                  }}
                </p>
              }
              @if (accepting() === t.id) {
                <div class="accept">
                  <label [for]="'collection-' + t.id">{{ 'trading.acceptInto' | transloco }}</label>
                  <select
                    [id]="'collection-' + t.id"
                    [ngModel]="targetId()"
                    (ngModelChange)="targetId.set($event)"
                  >
                    <option value="" disabled>{{ 'trading.pickCollection' | transloco }}</option>
                    @for (c of collections(); track c.id) {
                      <option [value]="c.id">{{ c.name }}</option>
                    }
                  </select>
                  <p-button
                    icon="pi pi-check"
                    [label]="'trading.accept' | transloco"
                    [disabled]="!targetId()"
                    [loading]="store.busyId() === t.id"
                    (onClick)="confirmAccept(t)"
                  />
                </div>
              }
              <div class="actions">
                @for (a of t.actions; track a) {
                  @if (!(a === 'accept' && accepting() === t.id)) {
                    <p-button
                      data-icon
                      [icon]="a === 'reject' || a === 'cancel' ? 'pi pi-times' : 'pi pi-check'"
                      [label]="'trading.' + a | transloco"
                      [severity]="a === 'reject' || a === 'cancel' ? 'danger' : 'primary'"
                      [outlined]="a === 'reject' || a === 'cancel'"
                      [loading]="store.busyId() === t.id"
                      (onClick)="run(t, a)"
                    />
                  }
                }
                <a
                  pButton
                  severity="contrast"
                  [outlined]="true"
                  [routerLink]="['/messages']"
                  [queryParams]="{ to: t.with.handle }"
                  ><i class="pi pi-envelope" aria-hidden="true"></i
                  >{{ 'trading.talk' | transloco }}</a
                >
                <a
                  pButton
                  severity="contrast"
                  [outlined]="true"
                  [routerLink]="['/u', t.with.handle]"
                  ><i class="pi pi-user" aria-hidden="true"></i
                  >{{ 'trading.viewProfile' | transloco }}</a
                >
              </div>
              @if (t.review; as review) {
                <p class="entry__review">
                  {{
                    'trading.yourReview'
                      | transloco: { rating: review.rating, comment: review.comment ?? '' }
                  }}
                </p>
              } @else if (t.canReview) {
                <form class="review" (ngSubmit)="sendReview(t)">
                  <label [for]="'rating-' + t.id">{{ 'trading.reviewRating' | transloco }}</label>
                  <select
                    [id]="'rating-' + t.id"
                    [name]="'rating-' + t.id"
                    [ngModel]="ratingOf(t.id)"
                    (ngModelChange)="setRating(t.id, $event)"
                  >
                    @for (n of ratings; track n) {
                      <option [ngValue]="n">{{ n }} / 5</option>
                    }
                  </select>
                  <label [for]="'comment-' + t.id">{{ 'trading.reviewComment' | transloco }}</label>
                  <textarea
                    pTextarea
                    [id]="'comment-' + t.id"
                    [name]="'comment-' + t.id"
                    rows="2"
                    [maxlength]="commentMax"
                    [ngModel]="commentOf(t.id)"
                    (ngModelChange)="setComment(t.id, $event)"
                  ></textarea>
                  <p-button
                    icon="pi pi-send"
                    type="submit"
                    [label]="'trading.sendReview' | transloco"
                    [loading]="store.busyId() === t.id"
                  />
                </form>
              }
            </li>
          }
        </ol>
        @if (store.cursor()) {
          <p-button
            icon="pi pi-chevron-down"
            [label]="'collections.items.loadMore' | transloco"
            [outlined]="true"
            [loading]="store.loadingMore()"
            (onClick)="store.loadMore()"
          />
        }
      } @else {
        <p-skeleton height="6rem" />
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      max-width: var(--gc-page-medium);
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
      flex-direction: column;
      gap: 0.5rem;
      padding: 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
      overflow-wrap: anywhere;
    }
    .entry__head,
    .entry__swap,
    .entry__confirm {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
    }
    .entry__head time {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .entry__message {
      margin: 0;
      padding-inline-start: 0.75rem;
      border-inline-start: 4px solid var(--gc-coral);
      white-space: pre-wrap;
    }
    .accept {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .accept select {
      min-height: 44px;
    }
    .review {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.5rem;
    }
    .review select {
      min-height: 44px;
    }
    .entry__review {
      margin: 0;
      white-space: pre-wrap;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
  `,
})
export class TradesPage {
  protected readonly store = inject(TradingStore);
  private readonly collectionsApi = inject(CollectionsApi);
  private readonly transloco = inject(TranslocoService);

  protected readonly filters = FILTERS;
  protected readonly ratings = [5, 4, 3, 2, 1] as const;
  protected readonly commentMax = TRADE_REVIEW_COMMENT_MAX_LENGTH;
  private readonly draftRatings = signal<Record<string, number>>({});
  private readonly draftComments = signal<Record<string, string>>({});
  /** Intercambio cuya aceptación está eligiendo colección. */
  protected readonly accepting = signal<string | null>(null);
  protected readonly targetId = signal('');
  protected readonly collections = signal<{ id: string; name: string }[]>([]);

  constructor() {
    void this.store.load(null);
  }

  protected severity(status: TradeStatus) {
    return SEVERITY[status];
  }

  protected when(iso: string): string {
    return relativeTime(iso, this.transloco.getActiveLang());
  }

  protected gives(t: Trade): string {
    return t.role === 'proposer' ? t.offered.title : t.requested.title;
  }

  protected gets(t: Trade): string {
    return t.role === 'proposer' ? t.requested.title : t.offered.title;
  }

  protected ratingOf(id: string): number {
    return this.draftRatings()[id] ?? 5;
  }

  protected setRating(id: string, value: number): void {
    this.draftRatings.update((current) => ({ ...current, [id]: value }));
  }

  protected commentOf(id: string): string {
    return this.draftComments()[id] ?? '';
  }

  protected setComment(id: string, value: string): void {
    this.draftComments.update((current) => ({ ...current, [id]: value }));
  }

  protected async sendReview(trade: Trade): Promise<void> {
    await this.store.review(trade, this.ratingOf(trade.id), this.commentOf(trade.id));
  }

  protected filter(f: TradeStatus | 'all'): void {
    void this.store.refresh(f === 'all' ? null : f);
  }

  protected async run(trade: Trade, action: TradeAction): Promise<void> {
    if (action === 'accept') {
      this.targetId.set('');
      this.accepting.set(trade.id);
      if (this.collections().length === 0) {
        const own = await firstValueFrom(this.collectionsApi.listCollections()).catch(() => []);
        this.collections.set(own.map((c) => ({ id: c.id, name: c.name })));
      }
      return;
    }
    await this.store.act(trade, action);
  }

  protected async confirmAccept(trade: Trade): Promise<void> {
    if (await this.store.act(trade, 'accept', this.targetId())) this.accepting.set(null);
  }
}
