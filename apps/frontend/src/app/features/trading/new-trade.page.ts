import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { firstValueFrom } from 'rxjs';
import { CollectionsApi } from '../../data-access/collections/collections-api.service';
import { ShowcaseApi } from '../../data-access/showcase/showcase-api.service';
import {
  TRADE_MESSAGE_MAX_LENGTH,
  TradingApi,
} from '../../data-access/trading/trading-api.service';
import { errorKeyOf } from '../../data-access/trading/trading.store';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';

interface Option {
  readonly id: string;
  readonly label: string;
}

/**
 * Proponer un intercambio (`/trades/new?collection=…&item=…`): se llega desde la ficha pública
 * del ítem que se quiere. Se elige qué ofrecer y dónde guardar lo que se reciba.
 */
@Component({
  selector: 'app-new-trade-page',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    TextareaModule,
    LoadErrorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header>
        <h1 class="page-title">{{ 'trading.new.title' | transloco }}</h1>
        @if (wanted(); as title) {
          <p class="page-intro">{{ 'trading.new.wanted' | transloco: { title } }}</p>
        }
        <p class="page-intro">{{ 'trading.new.noMoney' | transloco }}</p>
      </header>

      @if (loadFailed()) {
        <app-load-error messageKey="trading.errors.item_not_found" [retryable]="false" />
      } @else if (wanted()) {
        @if (errorKey(); as key) {
          <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
        }
        <form class="form panel" (ngSubmit)="submit()">
          <label for="offered-collection">{{ 'trading.new.offeredCollection' | transloco }}</label>
          <select
            id="offered-collection"
            name="offeredCollection"
            [ngModel]="offeredCollection()"
            (ngModelChange)="pickOfferedCollection($event)"
          >
            <option value="" disabled>{{ 'trading.pickCollection' | transloco }}</option>
            @for (c of collections(); track c.id) {
              <option [value]="c.id">{{ c.label }}</option>
            }
          </select>

          <label for="offered-item">{{ 'trading.new.offeredItem' | transloco }}</label>
          <select
            id="offered-item"
            name="offeredItem"
            [disabled]="items().length === 0"
            [ngModel]="offeredItem()"
            (ngModelChange)="offeredItem.set($event)"
          >
            <option value="" disabled>{{ 'trading.new.pickItem' | transloco }}</option>
            @for (i of items(); track i.id) {
              <option [value]="i.id">{{ i.label }}</option>
            }
          </select>

          <label for="target-collection">{{ 'trading.new.targetCollection' | transloco }}</label>
          <select
            id="target-collection"
            name="targetCollection"
            [ngModel]="targetCollection()"
            (ngModelChange)="targetCollection.set($event)"
          >
            <option value="" disabled>{{ 'trading.pickCollection' | transloco }}</option>
            @for (c of collections(); track c.id) {
              <option [value]="c.id">{{ c.label }}</option>
            }
          </select>

          <label for="trade-message">{{ 'trading.new.message' | transloco }}</label>
          <textarea
            pTextarea
            id="trade-message"
            name="message"
            rows="3"
            [maxlength]="maxLength"
            [ngModel]="message()"
            (ngModelChange)="message.set($event)"
          ></textarea>
          <small>{{ 'trading.new.hint' | transloco }}</small>

          <div class="actions">
            <p-button
              icon="pi pi-send"
              type="submit"
              [label]="'trading.new.submit' | transloco"
              [disabled]="!offeredItem() || !targetCollection()"
              [loading]="sending()"
            />
            <a pButton severity="contrast" [outlined]="true" routerLink="/trades"
              ><i class="pi pi-times" aria-hidden="true"></i
              >{{ 'trading.new.cancel' | transloco }}</a
            >
          </div>
        </form>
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
      margin: 0.25rem 0 0;
      color: var(--p-text-muted-color);
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .form label {
      font-weight: 700;
    }
    .form select {
      min-height: 44px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
      margin-top: 0.5rem;
    }
  `,
})
export class NewTradePage {
  /** Colección e ítem públicos que se piden (parámetros de la dirección). */
  readonly collection = input<string>();
  readonly item = input<string>();

  private readonly showcase = inject(ShowcaseApi);
  private readonly collectionsApi = inject(CollectionsApi);
  private readonly trading = inject(TradingApi);
  private readonly router = inject(Router);

  protected readonly maxLength = TRADE_MESSAGE_MAX_LENGTH;
  protected readonly wanted = signal<string | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly collections = signal<readonly Option[]>([]);
  protected readonly items = signal<readonly Option[]>([]);
  protected readonly offeredCollection = signal('');
  protected readonly offeredItem = signal('');
  protected readonly targetCollection = signal('');
  protected readonly message = signal('');
  protected readonly sending = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  constructor() {
    effect(() => {
      void this.load(this.collection(), this.item());
    });
  }

  private async load(collectionId: string | undefined, itemId: string | undefined): Promise<void> {
    if (!collectionId || !itemId) {
      this.loadFailed.set(true);
      return;
    }
    try {
      const [wanted, own] = await Promise.all([
        firstValueFrom(this.showcase.item(collectionId, itemId)),
        firstValueFrom(this.collectionsApi.listCollections()),
      ]);
      this.collections.set(own.map((c) => ({ id: c.id, label: c.name })));
      this.wanted.set(wanted.title);
    } catch {
      this.loadFailed.set(true);
    }
  }

  protected async pickOfferedCollection(collectionId: string): Promise<void> {
    this.offeredCollection.set(collectionId);
    this.offeredItem.set('');
    // Solo se puede ofrecer lo que está en propiedad.
    const page = await firstValueFrom(
      this.collectionsApi.listItems(collectionId, { status: 'owned' }),
    ).catch(() => null);
    this.items.set((page?.items ?? []).map((i) => ({ id: i.id, label: i.title })));
  }

  protected async submit(): Promise<void> {
    const requestedItemId = this.item();
    if (!requestedItemId || this.sending()) return;
    this.sending.set(true);
    this.errorKey.set(null);
    try {
      const message = this.message().trim();
      await firstValueFrom(
        this.trading.propose({
          offeredItemId: this.offeredItem(),
          requestedItemId,
          targetCollectionId: this.targetCollection(),
          ...(message ? { message } : {}),
        }),
      );
      await this.router.navigate(['/trades']);
    } catch (error) {
      this.errorKey.set(errorKeyOf(error));
    } finally {
      this.sending.set(false);
    }
  }
}
