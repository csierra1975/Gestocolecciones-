import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import type { WorkDefinition } from '@gestocolecciones/contracts';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { debounceTime, Subject } from 'rxjs';
import type { WorkDetails, WorkSearch } from '../../data-access/metadata/work-metadata-api.service';
import { DynamicFormBuilder } from '../../shared/dynamic-form/dynamic-form-builder';
import { DynamicFormComponent } from '../../shared/dynamic-form/dynamic-form.component';
import { BarcodeScannerComponent } from '../../shared/ui/barcode-scanner.component';
import { providerName, providerNoticeKey } from './metadata-providers';
import { SEARCH_DEBOUNCE_MS } from './ui/item-filters.component';
import { WorkCandidatesComponent, type CandidateView } from './ui/work-candidates.component';
import { WORK_SEARCH_MIN_LENGTH, WorkSearchStore } from './work-search.store';

/** Textos del buscador que dependen del tipo: `collectionTypes.<tipo>.search.<clave>`. */
export const workSearchKey = (typeId: string, key: string): string =>
  `collectionTypes.${typeId}.search.${key}`;

/** Clave del aviso cuando el buscador de un tipo no puede responder. */
export function workSearchErrorKey(typeId: string, code: string | null): string {
  if (code === 'metadata.not_configured') return workSearchKey(typeId, 'notConfigured');
  if (code === 'too_many_requests' || code === 'metadata.rate_limited') {
    return 'items.search.busy';
  }
  return workSearchKey(typeId, 'unavailable');
}

/**
 * Alta asistida de cualquier tipo de colección (ADR 084): busca por título y por los filtros que
 * declara el tipo, primero en nuestro catálogo y luego en su proveedor, y emite la ficha de la
 * obra elegida. Siempre cita al proveedor con un enlace y con el aviso que exija. Si falla,
 * avisa y el formulario manual sigue ahí.
 */
@Component({
  selector: 'app-work-search',
  imports: [
    BarcodeScannerComponent,
    FormsModule,
    TranslocoPipe,
    ButtonModule,
    InputTextModule,
    MessageModule,
    SkeletonModule,
    DynamicFormComponent,
    WorkCandidatesComponent,
  ],
  providers: [WorkSearchStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="work-search panel gc-rise" aria-labelledby="work-search-title">
      <h2 id="work-search-title" class="work-search__title">{{ key('title') | transloco }}</h2>
      <p class="work-search__hint">{{ key('hint') | transloco }}</p>
      <form
        class="work-search__form"
        [class.work-search__form--filtered]="work().searchFilters.length === 1"
        role="search"
        (submit)="$event.preventDefault()"
      >
        <div class="work-search__field">
          <label for="work-search-text">{{ key('text') | transloco }}</label>
          <input
            pInputText
            id="work-search-text"
            type="search"
            name="text"
            maxlength="100"
            autocomplete="off"
            [ngModel]="text()"
            (ngModelChange)="changeText($event)"
            [fluid]="true"
          />
        </div>
        @if (work().searchFilters.length > 0) {
          <app-dynamic-form
            idPrefix="work-search"
            [fields]="work().searchFilters"
            [form]="filterForm()"
          />
        }
      </form>
      @if (work().identifyBy.includes('barcode')) {
        <div class="work-search__scan">
          <p-button
            type="button"
            icon="pi pi-barcode"
            [outlined]="true"
            [label]="
              (scanOpen() ? 'items.search.scan.close' : 'items.search.scan.open') | transloco
            "
            [attr.aria-expanded]="scanOpen()"
            (onClick)="scanOpen.set(!scanOpen())"
          />
          @if (scanOpen()) {
            <app-barcode-scanner (code)="onCode($event)" />
          }
        </div>
      }

      <div
        aria-live="polite"
        class="work-search__results gc-refreshable"
        [attr.aria-busy]="store.refreshing()"
      >
        @switch (store.status()) {
          @case ('loading') {
            <div
              class="work-search__skeleton"
              role="status"
              [attr.aria-label]="'common.loading' | transloco"
            >
              <p-skeleton height="4.5rem" />
              <p-skeleton height="4.5rem" />
            </div>
          }
          @case ('error') {
            <p-message severity="warn">{{ errorKey(store.errorCode()) | transloco }}</p-message>
          }
          @case ('ready') {
            @if (store.source() === 'catalog') {
              <p class="work-search__hint">{{ key('fromCatalog') | transloco }}</p>
            }
            @if (store.results().length === 0) {
              <p class="work-search__hint">{{ key('empty') | transloco }}</p>
            } @else {
              <app-work-candidates
                [candidates]="candidates()"
                [provider]="provider()"
                [useKey]="key('use')"
                [picking]="store.picking()"
                [cover]="work().cover"
                (use)="pick($event)"
              />
              @if (store.errorCode(); as code) {
                <p-message severity="warn">{{ errorKey(code) | transloco }}</p-message>
              }
            }
            @if (store.source() === 'catalog') {
              <p-button
                type="button"
                [outlined]="true"
                icon="pi pi-search"
                [label]="key('searchProvider') | transloco: { provider: provider() }"
                (onClick)="searchProvider()"
              />
            }
            @if (store.results().length > 0) {
              <p class="work-search__attribution">
                {{ 'items.search.attribution' | transloco: { provider: provider() } }}.
                @if (noticeKey(); as notice) {
                  {{ notice | transloco }}
                }
              </p>
            }
          }
        }
      </div>
    </section>
  `,
  styles: `
    .work-search {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1.25rem 1.5rem 1.5rem;
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
    }
    .work-search__title {
      margin: 0;
      font-size: 1.375rem;
    }
    .work-search__hint,
    .work-search__attribution {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .work-search__attribution {
      margin-top: 0.75rem;
      font-size: 0.875rem;
    }
    .work-search__form {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
    }
    .work-search__form--filtered {
      grid-template-columns: minmax(0, 3fr) minmax(0, 1fr);
    }
    .work-search__field {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      min-width: 0;
    }
    .work-search__scan {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      align-items: flex-start;
    }
    .work-search__results {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      align-items: stretch;
    }
    .work-search__results > p-button {
      align-self: flex-start;
    }
    .work-search__skeleton {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    @media (max-width: 599px) {
      .work-search__form--filtered {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class WorkSearchComponent {
  /** Tipo de la colección (`movies`...) y la definición de su obra. */
  readonly typeId = input.required<string>();
  readonly work = input.required<WorkDefinition>();
  readonly picked = output<WorkDetails>();

  protected readonly store = inject(WorkSearchStore);
  protected readonly text = signal('');
  protected readonly scanOpen = signal(false);
  protected readonly provider = computed(() => providerName(this.store.provider()));
  protected readonly noticeKey = computed(() => providerNoticeKey(this.store.provider()));
  protected readonly candidates = computed<CandidateView[]>(() =>
    this.store.results().map((work) => ({
      externalId: work.externalId,
      title: work.title,
      meta: [work.releaseYear, work.subtitle].filter((v) => v !== null).map(String),
      coverUrl: work.coverUrl,
      sourceUrl: work.sourceUrl,
    })),
  );

  private readonly builder = inject(DynamicFormBuilder);
  protected readonly filterForm = computed(() => this.builder.build(this.work().searchFilters));
  /** Cambió el texto o un filtro. */
  private readonly changed = new Subject<void>();

  constructor() {
    this.changed
      .pipe(debounceTime(SEARCH_DEBOUNCE_MS), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => {
        if (this.filterForm().valid) void this.store.search(this.query(this.text()));
      });
    effect((onCleanup) => {
      const form = this.filterForm();
      const changes = form.valueChanges.subscribe(() => {
        this.changed.next();
      });
      onCleanup(() => {
        changes.unsubscribe();
      });
    });
  }

  protected key(name: string): string {
    return workSearchKey(this.typeId(), name);
  }

  protected errorKey(code: string | null): string {
    return workSearchErrorKey(this.typeId(), code);
  }

  protected changeText(text: string): void {
    this.text.set(text);
    if (text.trim().length < WORK_SEARCH_MIN_LENGTH) this.store.clear();
    this.changed.next();
  }

  /**
   * Un código leído con la cámara (o escrito) identifica la obra: se busca sin filtros y, si solo
   * hay una, se elige sola. El código queda en el buscador por si hay que corregirlo.
   */
  protected async onCode(code: string): Promise<void> {
    this.scanOpen.set(false);
    this.text.set(code);
    await this.store.search({ typeId: this.typeId(), text: code, filters: {} });
    const found = this.store.results();
    if (found.length === 1 && this.text() === code) await this.pick(found[0].externalId);
  }

  protected searchProvider(): void {
    void this.store.searchProvider(this.query(this.text()));
  }

  protected async pick(externalId: string): Promise<void> {
    const candidate = this.store.results().find((work) => work.externalId === externalId);
    if (!candidate) return;
    const details = await this.store.pick(this.typeId(), candidate);
    if (details) this.picked.emit(details);
  }

  private query(text: string): WorkSearch {
    const filters = this.builder.value(this.work().searchFilters, this.filterForm());
    return { typeId: this.typeId(), text, filters };
  }
}
