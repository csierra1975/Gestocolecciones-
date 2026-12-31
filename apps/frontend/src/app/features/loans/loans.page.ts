import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  type OnInit,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { firstValueFrom } from 'rxjs';
import { featureErrorKey } from '../../core/http/feature-error-key';
import {
  LOAN_BORROWER_MAX_LENGTH,
  LOAN_NOTE_MAX_LENGTH,
  LoansApi,
  type Loan,
} from '../../data-access/loans/loans-api.service';

type Tab = 'active' | 'returned';

/**
 * Mis préstamos (`/loans`). Con `?item=&title=` (desde el detalle de un ítem propio) aparece el
 * formulario para prestar ese ítem; sin él, solo se listan los préstamos.
 */
@Component({
  selector: 'app-loans-page',
  imports: [FormsModule, TranslocoPipe, ButtonModule, MessageModule, SkeletonModule, TagModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <h1 class="page-title">{{ 'loans.title' | transloco }}</h1>
      <p class="page-intro">{{ 'loans.intro' | transloco }}</p>

      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }

      @if (item()) {
        <form class="form panel" (ngSubmit)="lend()">
          <p>
            <strong>{{ 'loans.lending' | transloco: { title: title() } }}</strong>
          </p>
          <label for="loan-borrower">{{ 'loans.form.borrower' | transloco }}</label>
          <input
            id="loan-borrower"
            name="borrower"
            type="text"
            [maxlength]="borrowerMax"
            [ngModel]="borrower()"
            (ngModelChange)="borrower.set($event)"
          />
          <label for="loan-note">{{ 'loans.form.note' | transloco }}</label>
          <input
            id="loan-note"
            name="note"
            type="text"
            [maxlength]="noteMax"
            [ngModel]="note()"
            (ngModelChange)="note.set($event)"
          />
          <label for="loan-due">{{ 'loans.form.due' | transloco }}</label>
          <input
            id="loan-due"
            name="due"
            type="date"
            [min]="today"
            [ngModel]="due()"
            (ngModelChange)="due.set($event)"
          />
          <p-button
            icon="pi pi-users"
            type="submit"
            [label]="'loans.form.lend' | transloco"
            [disabled]="!borrower().trim()"
            [loading]="sending()"
          />
        </form>
      } @else {
        <p class="panel">{{ 'loans.lendHint' | transloco }}</p>
      }

      <div class="gc-tabs" role="group">
        @for (t of tabs; track t) {
          <button
            type="button"
            class="gc-tab"
            [class.gc-tab--active]="tab() === t"
            [attr.aria-pressed]="tab() === t"
            (click)="show(t)"
          >
            {{ 'loans.tabs.' + t | transloco }}
          </button>
        }
      </div>

      @if (loans(); as list) {
        @if (list.length === 0) {
          <p class="panel">
            {{ (listedTab() === 'active' ? 'loans.empty' : 'loans.emptyReturned') | transloco }}
          </p>
        }
        <ul class="entries gc-refreshable" [attr.aria-busy]="refreshing()">
          @for (loan of list; track loan.id) {
            <li class="entry gc-card">
              <p class="entry__head">
                <strong>{{ loan.itemTitle }}</strong>
                <span>→ {{ loan.borrower }}</span>
                @if (loan.overdue) {
                  <p-tag severity="danger" [value]="'loans.overdue' | transloco" />
                }
              </p>
              @if (loan.note) {
                <p class="entry__note">{{ loan.note }}</p>
              }
              <p class="entry__note">
                {{ 'loans.since' | transloco: { date: day(loan.lentAt) } }}
                @if (loan.dueDate) {
                  · {{ 'loans.dueOn' | transloco: { date: day(loan.dueDate) } }}
                }
                @if (loan.returnedAt) {
                  · {{ 'loans.returnedOn' | transloco: { date: day(loan.returnedAt) } }}
                }
              </p>
              @if (!loan.returnedAt) {
                <div class="actions">
                  <p-button
                    icon="pi pi-undo"
                    [outlined]="true"
                    [label]="'loans.giveBack' | transloco"
                    [loading]="busy() === loan.id"
                    (onClick)="giveBack(loan)"
                  />
                </div>
              }
            </li>
          }
        </ul>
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
    .form label {
      font-weight: 700;
    }
    .form input {
      min-height: 44px;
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
export class LoansPage implements OnInit {
  /** Ítem y título que se van a prestar (query de la ruta). */
  readonly item = input<string | undefined>(undefined);
  readonly title = input<string | undefined>(undefined);

  private readonly api = inject(LoansApi);
  private readonly transloco = inject(TranslocoService);

  protected readonly borrowerMax = LOAN_BORROWER_MAX_LENGTH;
  protected readonly noteMax = LOAN_NOTE_MAX_LENGTH;
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly tabs: readonly Tab[] = ['active', 'returned'];
  protected readonly tab = signal<Tab>('active');
  protected readonly loans = signal<Loan[] | null>(null);
  /** Pestaña a la que pertenece la lista a la vista: la anterior mientras llega la nueva. */
  protected readonly listedTab = signal<Tab>('active');
  protected readonly refreshing = computed(() => this.tab() !== this.listedTab());
  protected readonly borrower = signal('');
  protected readonly note = signal('');
  protected readonly due = signal('');
  protected readonly sending = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly errorKey = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected show(tab: Tab): void {
    if (tab === this.tab()) return;
    this.tab.set(tab);
    void this.load();
  }

  protected day(iso: string): string {
    return new Date(iso).toLocaleDateString(this.transloco.getActiveLang(), { timeZone: 'UTC' });
  }

  private async load(): Promise<void> {
    const tab = this.tab();
    try {
      const { items } = await firstValueFrom(this.api.list(tab));
      if (tab !== this.tab()) return;
      this.loans.set(items);
    } catch {
      if (tab !== this.tab()) return;
      this.loans.set([]);
      this.errorKey.set('loans.errors.load_failed');
    }
    this.listedTab.set(tab);
  }

  protected async lend(): Promise<void> {
    const itemId = this.item();
    if (!itemId || this.sending() || !this.borrower().trim()) return;
    this.sending.set(true);
    this.errorKey.set(null);
    try {
      const note = this.note().trim();
      const due = this.due();
      const created = await firstValueFrom(
        this.api.lend({
          itemId,
          borrower: this.borrower().trim(),
          ...(note ? { note } : {}),
          ...(due ? { dueDate: due } : {}),
        }),
      );
      if (this.tab() === 'active') this.loans.update((list) => [created, ...(list ?? [])]);
      this.borrower.set('');
      this.note.set('');
      this.due.set('');
    } catch (error) {
      this.errorKey.set(errorKeyOf(error));
    } finally {
      this.sending.set(false);
    }
  }

  protected async giveBack(loan: Loan): Promise<void> {
    this.busy.set(loan.id);
    this.errorKey.set(null);
    try {
      await firstValueFrom(this.api.giveBack(loan.id));
      this.loans.update((list) => (list ?? []).filter((l) => l.id !== loan.id));
    } catch (error) {
      this.errorKey.set(errorKeyOf(error));
    } finally {
      this.busy.set(null);
    }
  }
}

/** Un error de campo da su motivo concreto; si no, el código del problema. */
function errorKeyOf(error: unknown): string {
  return featureErrorKey('loans', error);
}
