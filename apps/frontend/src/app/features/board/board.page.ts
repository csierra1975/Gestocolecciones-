import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  untracked,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../../core/auth/session.store';
import { ApiError } from '../../core/http/api-error';
import {
  AD_TYPES,
  BoardApi,
  type Ad,
  type AdType,
} from '../../data-access/board/board-api.service';
import { formatMoney } from '../../shared/format/money';
import { relativeTime } from '../../shared/format/relative-time';

/** Tablón de anuncios (`/board`) y mis anuncios (`/board/mine`). */
@Component({
  selector: 'app-board-page',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    TagModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header>
        <h1 class="page-title">
          {{ (mine() ? 'board.mineTitle' : 'board.title') | transloco }}
        </h1>
        <p class="page-intro">{{ 'board.intro' | transloco }}</p>
        <div class="header-actions">
          @if (session.isAuthenticated()) {
            <a pButton routerLink="/board/new"
              ><i class="pi pi-plus" aria-hidden="true"></i>{{ 'board.publish' | transloco }}</a
            >
            @if (mine()) {
              <a pButton severity="contrast" [outlined]="true" routerLink="/board"
                ><i class="pi pi-megaphone" aria-hidden="true"></i
                >{{ 'board.viewBoard' | transloco }}</a
              >
            } @else {
              <a pButton severity="contrast" [outlined]="true" routerLink="/board/mine"
                ><i class="pi pi-user" aria-hidden="true"></i>{{ 'board.viewMine' | transloco }}</a
              >
            }
          } @else {
            <a pButton severity="contrast" [outlined]="true" routerLink="/auth/login"
              ><i class="pi pi-sign-in" aria-hidden="true"></i
              >{{ 'board.loginToPublish' | transloco }}</a
            >
          }
        </div>
      </header>

      <p-message severity="warn" class="scam">{{ 'board.scamWarning' | transloco }}</p-message>

      @if (!mine()) {
        <form class="filters panel" (ngSubmit)="search()">
          <div class="field">
            <label for="ad-type">{{ 'board.filterType' | transloco }}</label>
            <select id="ad-type" name="type" [ngModel]="type()" (ngModelChange)="type.set($event)">
              <option value="">{{ 'board.type.all' | transloco }}</option>
              @for (t of types; track t) {
                <option [value]="t">{{ 'board.type.' + t | transloco }}</option>
              }
            </select>
          </div>
          <div class="field field--text">
            <label for="ad-q">{{ 'board.filterText' | transloco }}</label>
            <input
              id="ad-q"
              name="q"
              type="search"
              [ngModel]="text()"
              (ngModelChange)="text.set($event)"
            />
          </div>
          <p-button icon="pi pi-search" type="submit" [label]="'board.search' | transloco" />
        </form>
      }

      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }

      @if (ads(); as list) {
        @if (list.length === 0) {
          <p class="panel">{{ (mine() ? 'board.emptyMine' : 'board.empty') | transloco }}</p>
        }
        <ol class="entries gc-refreshable" [attr.aria-busy]="refreshing()">
          @for (ad of list; track ad.id) {
            <li class="entry gc-card">
              <p class="entry__head">
                <p-tag
                  [value]="'board.type.' + ad.type | transloco"
                  [severity]="severity(ad.type)"
                />
                @if (ad.status === 'closed') {
                  <p-tag severity="secondary" [value]="'board.closed' | transloco" />
                }
                <strong class="entry__title">{{ ad.title }}</strong>
              </p>
              @if (ad.price; as price) {
                <p class="entry__price">{{ money(price) }}</p>
              } @else if (ad.type !== 'swap') {
                <p class="entry__price">{{ 'board.priceAgreed' | transloco }}</p>
              }
              @if (ad.description) {
                <p class="entry__description">{{ ad.description }}</p>
              }
              <p class="entry__meta">
                <a [routerLink]="['/u', ad.owner.handle]">@{{ ad.owner.handle }}</a>
                · <time [attr.datetime]="ad.createdAt">{{ when(ad.createdAt) }}</time>
              </p>
              <div class="actions">
                @if (mine()) {
                  @if (ad.status === 'open') {
                    <p-button
                      icon="pi pi-lock"
                      [label]="'board.close' | transloco"
                      [outlined]="true"
                      [loading]="busy() === ad.id"
                      (onClick)="close(ad)"
                    />
                  }
                  <p-button
                    icon="pi pi-trash"
                    severity="danger"
                    [outlined]="true"
                    [label]="'board.delete' | transloco"
                    [loading]="busy() === ad.id"
                    (onClick)="remove(ad)"
                  />
                } @else if (session.isAuthenticated()) {
                  <a
                    pButton
                    severity="contrast"
                    [outlined]="true"
                    [routerLink]="['/messages']"
                    [queryParams]="{ to: ad.owner.handle }"
                    ><i class="pi pi-envelope" aria-hidden="true"></i
                    >{{ 'board.contact' | transloco }}</a
                  >
                }
              </div>
            </li>
          }
        </ol>
        @if (cursor(); as next) {
          <p-button
            icon="pi pi-chevron-down"
            [label]="'collections.items.loadMore' | transloco"
            [outlined]="true"
            (onClick)="more(next)"
          />
        }
      } @else if (!errorKey()) {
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
    .header-actions,
    .filters,
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
    .filters {
      align-items: flex-end;
    }
    .field {
      display: flex;
      flex: 0 1 11rem;
      flex-direction: column;
      gap: 0.375rem;
      font-weight: 700;
    }
    .field--text {
      flex: 1 1 14rem;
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
    .entry p {
      margin: 0;
    }
    .entry__head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .entry__price {
      font-weight: 700;
    }
    .entry__description {
      white-space: pre-wrap;
    }
    .entry__meta {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
  `,
})
export class BoardPage {
  /** `true` en `/board/mine` (dato de la ruta). */
  readonly mine = input(false);

  protected readonly session = inject(SessionStore);
  private readonly api = inject(BoardApi);
  private readonly transloco = inject(TranslocoService);

  protected readonly types = AD_TYPES;
  protected readonly type = signal<AdType | ''>('');
  protected readonly text = signal('');
  protected readonly ads = signal<Ad[] | null>(null);
  protected readonly cursor = signal<string | null>(null);
  /** Se busca de nuevo con los anuncios anteriores todavía a la vista. */
  protected readonly refreshing = signal(false);
  private request = 0;
  protected readonly errorKey = signal<string | null>(null);
  protected readonly busy = signal<string | null>(null);

  constructor() {
    // Las entradas se enlazan después de construir: se carga cuando se sabe qué lista toca.
    effect(() => {
      this.mine();
      untracked(() => {
        this.ads.set(null);
        void this.search();
      });
    });
  }

  protected severity(type: AdType) {
    return type === 'sell' ? 'success' : type === 'buy' ? 'info' : 'warn';
  }

  protected money(price: NonNullable<Ad['price']>): string {
    return formatMoney(price, this.transloco.getActiveLang());
  }

  protected when(iso: string): string {
    return relativeTime(iso, this.transloco.getActiveLang());
  }

  protected async search(): Promise<void> {
    this.refreshing.set(true);
    this.errorKey.set(null);
    await this.load();
  }

  protected async more(cursor: string): Promise<void> {
    if (this.refreshing()) return;
    await this.load(cursor);
  }

  private async load(cursor?: string): Promise<void> {
    const current = ++this.request;
    try {
      const filter = this.type()
        ? { type: this.type() as AdType, q: this.text() }
        : { q: this.text() };
      const page = await firstValueFrom(
        this.mine() ? this.api.mine(cursor) : this.api.ads(filter, cursor),
      );
      if (current !== this.request) return;
      this.ads.update((ads) => [...(cursor ? (ads ?? []) : []), ...page.items]);
      this.cursor.set(page.nextCursor);
    } catch (error) {
      if (current !== this.request) return;
      this.ads.set([]);
      this.cursor.set(null);
      this.errorKey.set(
        error instanceof ApiError ? 'board.errors.load_failed' : 'errors.unexpected_error',
      );
    }
    this.refreshing.set(false);
  }

  protected async close(ad: Ad): Promise<void> {
    await this.act(ad, async () => {
      const closed = await firstValueFrom(this.api.close(ad.id));
      this.ads.update((list) => (list ?? []).map((a) => (a.id === closed.id ? closed : a)));
    });
  }

  protected async remove(ad: Ad): Promise<void> {
    await this.act(ad, async () => {
      await firstValueFrom(this.api.remove(ad.id));
      this.ads.update((list) => (list ?? []).filter((a) => a.id !== ad.id));
    });
  }

  private async act(ad: Ad, action: () => Promise<void>): Promise<void> {
    this.busy.set(ad.id);
    this.errorKey.set(null);
    try {
      await action();
    } catch {
      this.errorKey.set('board.errors.action_failed');
    } finally {
      this.busy.set(null);
    }
  }
}
