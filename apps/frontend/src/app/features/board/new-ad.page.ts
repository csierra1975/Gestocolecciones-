import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
  type OnInit,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { firstValueFrom } from 'rxjs';
import { featureErrorKey } from '../../core/http/feature-error-key';
import {
  AD_DESCRIPTION_MAX_LENGTH,
  AD_TITLE_MAX_LENGTH,
  AD_TYPES,
  BoardApi,
  type AdType,
} from '../../data-access/board/board-api.service';
import { toMinorMoney } from '../../shared/format/money';

const CURRENCIES = ['EUR', 'USD', 'GBP', 'JPY'] as const;

/** Publicar un anuncio (`/board/new`). */
@Component({
  selector: 'app-new-ad-page',
  imports: [FormsModule, RouterLink, TranslocoPipe, ButtonModule, MessageModule, TextareaModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <h1 class="page-title">{{ 'board.new.title' | transloco }}</h1>
      <p-message severity="warn">{{ 'board.scamWarning' | transloco }}</p-message>
      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }
      <form class="form panel" (ngSubmit)="submit()">
        <label for="ad-kind">{{ 'board.new.type' | transloco }}</label>
        <select id="ad-kind" name="type" [ngModel]="type()" (ngModelChange)="type.set($event)">
          @for (t of types; track t) {
            <option [value]="t">{{ 'board.type.' + t | transloco }}</option>
          }
        </select>

        <label for="ad-title">{{ 'board.new.adTitle' | transloco }}</label>
        <input
          id="ad-title"
          name="title"
          type="text"
          [maxlength]="titleMax"
          [ngModel]="adTitle()"
          (ngModelChange)="adTitle.set($event)"
        />

        <label for="ad-description">{{ 'board.new.description' | transloco }}</label>
        <textarea
          pTextarea
          id="ad-description"
          name="description"
          rows="5"
          [maxlength]="descriptionMax"
          [ngModel]="description()"
          (ngModelChange)="description.set($event)"
        ></textarea>
        <small>{{ 'board.new.hint' | transloco }}</small>

        @if (type() !== 'swap') {
          <label for="ad-price">{{ 'board.new.price' | transloco }}</label>
          <div class="price">
            <input
              id="ad-price"
              name="price"
              type="number"
              min="0"
              step="0.01"
              [ngModel]="price()"
              (ngModelChange)="price.set($event)"
            />
            <select
              name="currency"
              [attr.aria-label]="'board.new.currency' | transloco"
              [ngModel]="currency()"
              (ngModelChange)="currency.set($event)"
            >
              @for (c of currencies; track c) {
                <option [value]="c">{{ c }}</option>
              }
            </select>
          </div>
        }

        <div class="actions">
          <p-button
            icon="pi pi-send"
            type="submit"
            [label]="'board.new.submit' | transloco"
            [disabled]="!adTitle().trim()"
            [loading]="sending()"
          />
          <a pButton severity="contrast" [outlined]="true" routerLink="/board"
            ><i class="pi pi-arrow-left" aria-hidden="true"></i
            >{{ 'board.new.cancel' | transloco }}</a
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
    .form {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .form label {
      font-weight: 700;
    }
    .form select,
    .form input {
      min-height: 44px;
    }
    .price,
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
  `,
})
export class NewAdPage implements OnInit {
  /** Ficha de catálogo y título con los que llega el formulario (query de la ruta). */
  readonly entry = input<string | undefined>(undefined);
  readonly title = input<string | undefined>(undefined);

  private readonly api = inject(BoardApi);
  private readonly router = inject(Router);

  protected readonly types = AD_TYPES;
  protected readonly currencies = CURRENCIES;
  protected readonly titleMax = AD_TITLE_MAX_LENGTH;
  protected readonly descriptionMax = AD_DESCRIPTION_MAX_LENGTH;
  protected readonly type = signal<AdType>('sell');
  protected readonly adTitle = signal('');
  protected readonly description = signal('');
  protected readonly price = signal<number | null>(null);
  protected readonly currency = signal<string>('EUR');
  protected readonly sending = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  ngOnInit(): void {
    const prefill = this.title();
    if (prefill) this.adTitle.set(prefill.slice(0, AD_TITLE_MAX_LENGTH));
  }

  protected async submit(): Promise<void> {
    if (this.sending() || !this.adTitle().trim()) return;
    this.sending.set(true);
    this.errorKey.set(null);
    try {
      const description = this.description().trim();
      const price = this.price();
      await firstValueFrom(
        this.api.create({
          type: this.type(),
          title: this.adTitle().trim(),
          ...(this.entry() ? { catalogEntryId: this.entry() } : {}),
          ...(description ? { description } : {}),
          ...(this.type() !== 'swap' && price !== null
            ? { price: toMinorMoney(price, this.currency()) }
            : {}),
        }),
      );
      await this.router.navigate(['/board/mine']);
    } catch (error) {
      this.errorKey.set(errorKeyOf(error));
    } finally {
      this.sending.set(false);
    }
  }
}

/** Un error de campo da su motivo concreto; si no, el código del problema. */
function errorKeyOf(error: unknown): string {
  return featureErrorKey('board', error);
}
