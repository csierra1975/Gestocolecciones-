import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  type OnInit,
  signal,
  type WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { firstValueFrom } from 'rxjs';
import {
  AGREEMENT_ITEMS_MAX,
  AGREEMENT_SHIPPING_DETAILS_MAX_LENGTH,
  AGREEMENT_TERMS_MAX_LENGTH,
  type AgreementKind,
  type AgreementParty,
  AgreementsApi,
  type DeliveryMethod,
  type ProposeAgreementRequest,
} from '../../data-access/agreements/agreements-api.service';
import { agreementErrorKeyOf } from '../../data-access/agreements/agreements.store';
import { CollectionsApi } from '../../data-access/collections/collections-api.service';
import { ShowcaseApi } from '../../data-access/showcase/showcase-api.service';
import { toMinorMoney } from '../../shared/format/money';

interface Option {
  readonly id: string;
  readonly label: string;
}

const CURRENCIES = ['EUR', 'USD', 'GBP', 'JPY'] as const;

/**
 * Registrar un acuerdo (`/agreements/new`). Se puede llegar desde un ítem propio
 * (`?collection=…&item=…`) o desde la ficha pública de un ítem ajeno
 * (`?with=…&theirCollection=…&theirItem=…`).
 */
@Component({
  selector: 'app-new-agreement-page',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    InputTextModule,
    MessageModule,
    TextareaModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header>
        <h1 class="page-title">{{ 'agreements.new.title' | transloco }}</h1>
        <p class="page-intro">{{ 'agreements.new.intro' | transloco }}</p>
      </header>

      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }

      <form class="form" (ngSubmit)="submit()">
        <fieldset class="group panel">
          <legend>{{ 'agreements.new.kind' | transloco }}</legend>
          @for (k of kinds; track k) {
            <label class="choice">
              <input
                type="radio"
                name="kind"
                [value]="k"
                [ngModel]="kind()"
                (ngModelChange)="kind.set($event)"
              />
              {{ 'agreements.new.kinds.' + k | transloco }}
            </label>
          }
        </fieldset>

        <div class="group panel">
          <label for="agreement-with">{{ 'agreements.new.with' | transloco }}</label>
          <div class="row">
            <input
              pInputText
              id="agreement-with"
              name="with"
              autocomplete="off"
              [ngModel]="handle()"
              (ngModelChange)="setHandle($event)"
            />
            <p-button
              icon="pi pi-search"
              type="button"
              [label]="'agreements.new.loadTheirs' | transloco"
              [outlined]="true"
              [disabled]="!handle().trim()"
              (onClick)="loadTheirCollections()"
            />
          </div>
        </div>

        <fieldset class="group panel">
          <legend>{{ 'agreements.new.give' | transloco }}</legend>
          <label for="my-collection">{{ 'agreements.new.collection' | transloco }}</label>
          <select
            id="my-collection"
            name="myCollection"
            [ngModel]="myCollection()"
            (ngModelChange)="pickMyCollection($event)"
          >
            <option value="" disabled>{{ 'agreements.new.pickCollection' | transloco }}</option>
            @for (c of myCollections(); track c.id) {
              <option [value]="c.id">{{ c.label }}</option>
            }
          </select>
          @for (i of myItems(); track i.id) {
            <label class="choice">
              <input type="checkbox" [checked]="i.id in given()" (change)="toggle(given, i)" />
              {{ i.label }}
            </label>
          }
          <p class="picked">{{ summary(given()) }}</p>
        </fieldset>

        <fieldset class="group panel">
          <legend>{{ 'agreements.new.receive' | transloco }}</legend>
          @if (theirCollections().length > 0) {
            <label for="their-collection">{{ 'agreements.new.collection' | transloco }}</label>
            <select
              id="their-collection"
              name="theirCollectionSelect"
              [ngModel]="theirCollectionId()"
              (ngModelChange)="pickTheirCollection($event)"
            >
              <option value="" disabled>{{ 'agreements.new.pickCollection' | transloco }}</option>
              @for (c of theirCollections(); track c.id) {
                <option [value]="c.id">{{ c.label }}</option>
              }
            </select>
            @for (i of theirItems(); track i.id) {
              <label class="choice">
                <input
                  type="checkbox"
                  [checked]="i.id in received()"
                  (change)="toggle(received, i)"
                />
                {{ i.label }}
              </label>
            }
          } @else {
            <small>{{ 'agreements.new.receiveHint' | transloco }}</small>
          }
          <p class="picked">{{ summary(received()) }}</p>
        </fieldset>

        <fieldset class="group panel">
          <legend>{{ 'agreements.price' | transloco }}</legend>
          <div class="row">
            <input
              id="agreement-price"
              name="price"
              type="number"
              min="0"
              step="0.01"
              [attr.aria-label]="'agreements.new.amount' | transloco"
              [ngModel]="price()"
              (ngModelChange)="price.set($event)"
            />
            <select
              name="currency"
              [attr.aria-label]="'agreements.new.currency' | transloco"
              [ngModel]="currency()"
              (ngModelChange)="currency.set($event)"
            >
              @for (c of currencies; track c) {
                <option [value]="c">{{ c }}</option>
              }
            </select>
          </div>
          @if (kind() === 'exchange') {
            <label for="price-paid-by">{{ 'agreements.new.whoPays' | transloco }}</label>
            <select
              id="price-paid-by"
              name="pricePaidBy"
              [ngModel]="pricePaidBy()"
              (ngModelChange)="pricePaidBy.set($event)"
            >
              @for (p of parties; track p) {
                <option [value]="p">{{ 'agreements.new.parties.' + p | transloco }}</option>
              }
            </select>
          } @else {
            <small>{{ 'agreements.new.saleHint' | transloco }}</small>
          }
        </fieldset>

        <fieldset class="group panel">
          <legend>{{ 'agreements.delivery' | transloco }}</legend>
          @for (d of deliveries; track d) {
            <label class="choice">
              <input
                type="radio"
                name="delivery"
                [value]="d"
                [ngModel]="delivery()"
                (ngModelChange)="delivery.set($event)"
              />
              {{ 'agreements.deliveryMethod.' + d | transloco }}
            </label>
          }
          @if (delivery() === 'shipping') {
            <label for="shipping-cost">{{ 'agreements.new.shippingCost' | transloco }}</label>
            <input
              id="shipping-cost"
              name="shippingCost"
              type="number"
              min="0"
              step="0.01"
              [ngModel]="shippingCost()"
              (ngModelChange)="shippingCost.set($event)"
            />
            <label for="shipping-paid-by">{{ 'agreements.new.whoPaysShipping' | transloco }}</label>
            <select
              id="shipping-paid-by"
              name="shippingPaidBy"
              [ngModel]="shippingPaidBy()"
              (ngModelChange)="shippingPaidBy.set($event)"
            >
              @for (p of parties; track p) {
                <option [value]="p">{{ 'agreements.new.parties.' + p | transloco }}</option>
              }
            </select>
          }
          <label for="shipping-details">{{ 'agreements.shippingDetails' | transloco }}</label>
          <textarea
            pTextarea
            id="shipping-details"
            name="shippingDetails"
            rows="2"
            [maxlength]="shippingMax"
            [ngModel]="shippingDetails()"
            (ngModelChange)="shippingDetails.set($event)"
          ></textarea>
          <small>{{ 'agreements.new.shippingHint' | transloco }}</small>
        </fieldset>

        <div class="group panel">
          <label for="agreement-terms">{{ 'agreements.terms' | transloco }}</label>
          <textarea
            pTextarea
            id="agreement-terms"
            name="terms"
            rows="3"
            [maxlength]="termsMax"
            [ngModel]="terms()"
            (ngModelChange)="terms.set($event)"
          ></textarea>
          <small>{{ 'agreements.new.termsHint' | transloco }}</small>
        </div>

        <p class="disclaimer">{{ 'agreements.disclaimer' | transloco }}</p>
        <div class="actions">
          <p-button
            icon="pi pi-check"
            type="submit"
            [label]="'agreements.new.submit' | transloco"
            [disabled]="!ready()"
            [loading]="sending()"
          />
          <a pButton severity="contrast" [outlined]="true" routerLink="/agreements"
            ><i class="pi pi-times" aria-hidden="true"></i
            >{{ 'agreements.new.cancel' | transloco }}</a
          >
        </div>
      </form>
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
    .form,
    .group {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .form {
      gap: 1rem;
    }
    .group {
      margin: 0;
    }
    .group legend,
    .form > label,
    .group > label:not(.choice) {
      font-weight: 700;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .choice {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
    }
    select,
    input[type='number'] {
      min-height: 44px;
    }
    .picked {
      margin: 0;
      color: var(--p-text-muted-color);
      overflow-wrap: anywhere;
    }
    .disclaimer {
      margin: 0;
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
    }
  `,
})
export class NewAgreementPage implements OnInit {
  /** Ítem propio de partida (parámetros de la dirección). */
  readonly collection = input<string>();
  readonly item = input<string>();
  /** Persona e ítem público de partida. */
  readonly with = input<string>();
  readonly theirCollection = input<string>();
  readonly theirItem = input<string>();

  private readonly agreements = inject(AgreementsApi);
  private readonly collectionsApi = inject(CollectionsApi);
  private readonly showcase = inject(ShowcaseApi);
  private readonly router = inject(Router);

  protected readonly kinds: readonly AgreementKind[] = ['sale', 'exchange'];
  protected readonly deliveries: readonly DeliveryMethod[] = ['in_person', 'shipping'];
  protected readonly parties: readonly AgreementParty[] = ['proposer', 'counterparty'];
  protected readonly currencies = CURRENCIES;
  protected readonly shippingMax = AGREEMENT_SHIPPING_DETAILS_MAX_LENGTH;
  protected readonly termsMax = AGREEMENT_TERMS_MAX_LENGTH;

  protected readonly kind = signal<AgreementKind>('sale');
  protected readonly handle = signal('');
  protected readonly myCollections = signal<readonly Option[]>([]);
  protected readonly myCollection = signal('');
  protected readonly myItems = signal<readonly Option[]>([]);
  protected readonly theirCollections = signal<readonly Option[]>([]);
  protected readonly theirCollectionId = signal('');
  protected readonly theirItems = signal<readonly Option[]>([]);
  /** Ítems elegidos de cada lado, por id, con su título. */
  protected readonly given = signal<Readonly<Record<string, string>>>({});
  protected readonly received = signal<Readonly<Record<string, string>>>({});
  protected readonly price = signal<number | null>(null);
  protected readonly currency = signal<string>('EUR');
  protected readonly pricePaidBy = signal<AgreementParty>('proposer');
  protected readonly delivery = signal<DeliveryMethod>('in_person');
  protected readonly shippingCost = signal<number | null>(null);
  protected readonly shippingPaidBy = signal<AgreementParty>('counterparty');
  protected readonly shippingDetails = signal('');
  protected readonly terms = signal('');
  protected readonly sending = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  protected readonly ready = computed(() => {
    const mine = Object.keys(this.given()).length;
    const theirs = Object.keys(this.received()).length;
    if (!this.handle().trim() || mine + theirs === 0) return false;
    if (this.kind() === 'sale') return (mine === 0 || theirs === 0) && (this.price() ?? 0) > 0;
    return mine > 0 && theirs > 0;
  });

  ngOnInit(): void {
    void this.prefill();
  }

  /** Parte de lo que llega en la dirección: un ítem propio o uno público de otra persona. */
  private async prefill(): Promise<void> {
    const own = await firstValueFrom(this.collectionsApi.listCollections()).catch(() => []);
    this.myCollections.set(own.map((c) => ({ id: c.id, label: c.name })));
    const collectionId = this.collection();
    const itemId = this.item();
    if (collectionId) {
      await this.pickMyCollection(collectionId);
      const preset = this.myItems().find((i) => i.id === itemId);
      if (preset) this.given.set({ [preset.id]: preset.label });
    }
    const handle = this.with();
    if (handle) {
      this.handle.set(handle);
      this.kind.set(this.theirItem() ? 'exchange' : 'sale');
      await this.loadTheirCollections();
      const theirCollection = this.theirCollection();
      if (theirCollection) {
        await this.pickTheirCollection(theirCollection);
        const preset = this.theirItems().find((i) => i.id === this.theirItem());
        if (preset) this.received.set({ [preset.id]: preset.label });
      }
    }
  }

  protected setHandle(value: string): void {
    this.handle.set(value);
    // Otra persona: lo elegido de la anterior ya no vale.
    this.theirCollections.set([]);
    this.theirItems.set([]);
    this.received.set({});
  }

  protected async pickMyCollection(collectionId: string): Promise<void> {
    this.myCollection.set(collectionId);
    // Solo lo que está en propiedad y libre de otro acuerdo.
    const page = await firstValueFrom(
      this.collectionsApi.listItems(collectionId, { status: 'owned' }),
    ).catch(() => null);
    this.myItems.set(
      (page?.items ?? [])
        .filter((i) => !i.lockedByAgreementId)
        .map((i) => ({ id: i.id, label: i.title })),
    );
  }

  protected async loadTheirCollections(): Promise<void> {
    const handle = this.handle().trim().replace(/^@/, '');
    if (!handle) return;
    this.errorKey.set(null);
    try {
      const list = await firstValueFrom(this.showcase.profileCollections(handle));
      this.theirCollections.set(list.items.map((c) => ({ id: c.id, label: c.name })));
    } catch (error) {
      this.errorKey.set(agreementErrorKeyOf(error));
    }
  }

  protected async pickTheirCollection(collectionId: string): Promise<void> {
    this.theirCollectionId.set(collectionId);
    const page = await firstValueFrom(this.showcase.items(collectionId)).catch(() => null);
    this.theirItems.set(
      (page?.items ?? [])
        .filter((i) => i.status === 'owned')
        .map((i) => ({ id: i.id, label: i.title })),
    );
  }

  protected toggle(side: WritableSignal<Readonly<Record<string, string>>>, option: Option): void {
    side.update((current) => {
      if (option.id in current) {
        return Object.fromEntries(Object.entries(current).filter(([id]) => id !== option.id));
      }
      if (Object.keys(current).length >= AGREEMENT_ITEMS_MAX) return current;
      return { ...current, [option.id]: option.label };
    });
  }

  protected summary(picked: Readonly<Record<string, string>>): string {
    return Object.values(picked)
      .map((title) => `«${title}»`)
      .join(', ');
  }

  protected async submit(): Promise<void> {
    if (this.sending() || !this.ready()) return;
    this.sending.set(true);
    this.errorKey.set(null);
    try {
      await firstValueFrom(this.agreements.propose(this.request()));
      await this.router.navigate(['/agreements']);
    } catch (error) {
      this.errorKey.set(agreementErrorKeyOf(error));
    } finally {
      this.sending.set(false);
    }
  }

  private request(): ProposeAgreementRequest {
    const price = this.price();
    const cost = this.shippingCost();
    const shipping = this.delivery() === 'shipping';
    const details = this.shippingDetails().trim();
    const terms = this.terms().trim();
    return {
      kind: this.kind(),
      counterpartyHandle: this.handle().trim().replace(/^@/, ''),
      givenItemIds: Object.keys(this.given()),
      receivedItemIds: Object.keys(this.received()),
      delivery: this.delivery(),
      ...(price !== null && price > 0
        ? {
            price: toMinorMoney(price, this.currency()),
            ...(this.kind() === 'exchange' ? { pricePaidBy: this.pricePaidBy() } : {}),
          }
        : {}),
      ...(shipping && cost !== null
        ? {
            shippingCost: toMinorMoney(cost, this.currency()),
            shippingPaidBy: this.shippingPaidBy(),
          }
        : {}),
      ...(details ? { shippingDetails: details } : {}),
      ...(terms ? { terms } : {}),
    };
  }
}
