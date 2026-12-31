import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
  type OnInit,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { firstValueFrom } from 'rxjs';
import { AgentDrafts } from '../../core/agent/agent-drafts';
import { featureErrorKey } from '../../core/http/feature-error-key';
import {
  WISH_NOTE_MAX_LENGTH,
  WISH_TITLE_MAX_LENGTH,
  WishlistApi,
  type Wish,
} from '../../data-access/wishlist/wishlist-api.service';
import { formatMoney, toMinorMoney } from '../../shared/format/money';

const CURRENCIES = ['EUR', 'USD', 'GBP', 'JPY'] as const;

/**
 * Mi lista de deseos (`/wishlist`). Con `?entry=&title=` (desde la ficha pública de un ítem) el
 * formulario llega relleno y el deseo queda ligado a la ficha del catálogo, que es lo que activa
 * los avisos del tablón.
 */
@Component({
  selector: 'app-wishlist-page',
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
      <h1 class="page-title">{{ 'wishlist.title' | transloco }}</h1>
      <p class="page-intro">{{ 'wishlist.intro' | transloco }}</p>

      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }

      @if (agentFilled()) {
        <p-message severity="info">{{ 'agent.filled' | transloco }}</p-message>
      }
      <form class="form panel" (ngSubmit)="add()">
        <label for="wish-title">{{ 'wishlist.form.title' | transloco }}</label>
        <input
          id="wish-title"
          name="title"
          type="text"
          [maxlength]="titleMax"
          [ngModel]="text()"
          (ngModelChange)="text.set($event)"
        />
        <label for="wish-note">{{ 'wishlist.form.note' | transloco }}</label>
        <input
          id="wish-note"
          name="note"
          type="text"
          [maxlength]="noteMax"
          [ngModel]="note()"
          (ngModelChange)="note.set($event)"
        />
        <label for="wish-max">{{ 'wishlist.form.maxPrice' | transloco }}</label>
        <div class="price">
          <input
            id="wish-max"
            name="maxPrice"
            type="number"
            min="0"
            step="0.01"
            [ngModel]="maxPrice()"
            (ngModelChange)="maxPrice.set($event)"
          />
          <select
            name="currency"
            [attr.aria-label]="'wishlist.form.currency' | transloco"
            [ngModel]="currency()"
            (ngModelChange)="currency.set($event)"
          >
            @for (c of currencies; track c) {
              <option [value]="c">{{ c }}</option>
            }
          </select>
        </div>
        @if (entry()) {
          <small>{{ 'wishlist.form.linked' | transloco }}</small>
        } @else {
          <small>{{ 'wishlist.form.notLinked' | transloco }}</small>
        }
        <p-button
          icon="pi pi-plus"
          type="submit"
          [label]="'wishlist.form.add' | transloco"
          [disabled]="!text().trim()"
          [loading]="sending()"
        />
      </form>

      @if (wishes(); as list) {
        @if (list.length === 0) {
          <p class="panel">{{ 'wishlist.empty' | transloco }}</p>
        }
        <ul class="entries">
          @for (wish of list; track wish.id) {
            <li class="entry gc-card">
              <p class="entry__head">
                <strong>{{ wish.title }}</strong>
                @if (wish.catalogEntryId) {
                  <p-tag severity="info" [value]="'wishlist.withAlerts' | transloco" />
                }
              </p>
              @if (wish.note) {
                <p class="entry__note">{{ wish.note }}</p>
              }
              @if (wish.maxPrice; as max) {
                <p class="entry__note">
                  {{ 'wishlist.upTo' | transloco: { price: money(max) } }}
                </p>
              }
              <div class="actions">
                <p-button
                  icon="pi pi-trash"
                  severity="danger"
                  [outlined]="true"
                  [label]="'wishlist.remove' | transloco"
                  [loading]="busy() === wish.id"
                  (onClick)="remove(wish)"
                />
              </div>
            </li>
          }
        </ul>
        <a class="board-link" pButton severity="contrast" [outlined]="true" routerLink="/board"
          ><i class="pi pi-megaphone" aria-hidden="true"></i
          >{{ 'wishlist.viewBoard' | transloco }}</a
        >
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
      max-width: var(--gc-page-narrow);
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
    .form {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      align-items: flex-start;
    }
    .form > input {
      width: 100%;
    }
    .price input {
      flex: 0 1 12rem;
    }
    .board-link {
      align-self: flex-start;
    }
    .form label {
      font-weight: 700;
    }
    .form input,
    .form select {
      min-height: 44px;
    }
    .price {
      display: flex;
      width: 100%;
      gap: 0.75rem;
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
    .entry__note {
      color: var(--p-text-muted-color);
    }
  `,
})
export class WishlistPage implements OnInit {
  /** Ficha de catálogo y título con los que llega el formulario (query de la ruta). */
  readonly entry = input<string | undefined>(undefined);
  readonly title = input<string | undefined>(undefined);

  private readonly api = inject(WishlistApi);
  private readonly transloco = inject(TranslocoService);

  protected readonly currencies = CURRENCIES;
  protected readonly titleMax = WISH_TITLE_MAX_LENGTH;
  protected readonly noteMax = WISH_NOTE_MAX_LENGTH;
  protected readonly wishes = signal<Wish[] | null>(null);
  protected readonly text = signal('');
  protected readonly note = signal('');
  protected readonly maxPrice = signal<number | null>(null);
  protected readonly currency = signal<string>('EUR');
  protected readonly sending = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly errorKey = signal<string | null>(null);

  protected readonly agentFilled = signal(false);
  private readonly agentDrafts = inject(AgentDrafts);

  constructor() {
    // Borrador de un agente (ADR 088): escribe el título y no añade nada.
    effect(() => {
      const pending = this.agentDrafts.pending();
      if (pending?.draft.form !== 'wish') return;
      const { title } = pending.draft;
      untracked(() => {
        this.text.set(title.slice(0, WISH_TITLE_MAX_LENGTH));
        this.agentFilled.set(true);
        pending.done({ filled: ['title'], rejected: [] });
      });
    });
  }

  ngOnInit(): void {
    const prefill = this.title();
    if (prefill) this.text.set(prefill.slice(0, WISH_TITLE_MAX_LENGTH));
    void this.load();
  }

  protected money(price: NonNullable<Wish['maxPrice']>): string {
    return formatMoney(price, this.transloco.getActiveLang());
  }

  private async load(): Promise<void> {
    try {
      this.wishes.set((await firstValueFrom(this.api.list())).items);
    } catch {
      this.wishes.set([]);
      this.errorKey.set('wishlist.errors.load_failed');
    }
  }

  protected async add(): Promise<void> {
    if (this.sending() || !this.text().trim()) return;
    this.sending.set(true);
    this.errorKey.set(null);
    try {
      const note = this.note().trim();
      const max = this.maxPrice();
      const entry = this.entry();
      const created = await firstValueFrom(
        this.api.add({
          title: this.text().trim(),
          ...(entry ? { catalogEntryId: entry } : {}),
          ...(note ? { note } : {}),
          ...(max !== null ? { maxPrice: toMinorMoney(max, this.currency()) } : {}),
        }),
      );
      this.wishes.update((list) => [created, ...(list ?? [])]);
      this.text.set('');
      this.note.set('');
      this.maxPrice.set(null);
    } catch (error) {
      this.errorKey.set(errorKeyOf(error));
    } finally {
      this.sending.set(false);
    }
  }

  protected async remove(wish: Wish): Promise<void> {
    this.busy.set(wish.id);
    this.errorKey.set(null);
    try {
      await firstValueFrom(this.api.remove(wish.id));
      this.wishes.update((list) => (list ?? []).filter((w) => w.id !== wish.id));
    } catch {
      this.errorKey.set('wishlist.errors.action_failed');
    } finally {
      this.busy.set(null);
    }
  }
}

/** Un error de campo da su motivo concreto; si no, el código del problema. */
function errorKeyOf(error: unknown): string {
  return featureErrorKey('wishlist', error);
}
