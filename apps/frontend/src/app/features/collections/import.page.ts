import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  type OnInit,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IMPORT_MAX_ROWS } from '@gestocolecciones/contracts';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import { injectActiveLang } from '../../core/i18n/active-lang';
import { ApiError } from '../../core/http/api-error';
import {
  ImportsApi,
  type ImportCandidate,
  type ImportRow,
  type ImportSelection,
} from '../../data-access/imports/imports-api.service';
import { formatMoney, type MinorMoney } from '../../shared/format/money';
import { LoadErrorComponent } from '../../shared/ui/load-error.component';
import { errorKey, isNotFound } from './feedback';
import {
  fileErrorKey,
  issueField,
  issueKey,
  ROW_FILTERS,
  rowCounts,
  rowsFor,
  rowsToImport,
  selectionValue,
  undecided,
  type RowFilter,
} from './import-model';
import { importFileProblem, ImportStore } from './import.store';
import { BackLinkComponent } from '../../shared/ui/back-link.component';

/** Filas que se pintan de cada vez: un CSV puede tener miles. */
const PAGE = 50;

/**
 * Importar un CSV (`/collections/:collectionId/import`): subir, esperar a la identificación,
 * revisar fila a fila, confirmar y, si hace falta, deshacer. La importación en curso va en
 * la URL (`?import=<id>`) para poder volver a ella.
 */
@Component({
  selector: 'app-import-page',
  imports: [
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    ConfirmDialogModule,
    MessageModule,
    ProgressBarModule,
    SkeletonModule,
    LoadErrorComponent,
    BackLinkComponent,
  ],
  providers: [ImportStore, ConfirmationService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <nav [attr.aria-label]="'common.breadcrumb' | transloco">
        <app-back-link
          [link]="['/collections', collectionId()]"
          [label]="'collections.items.back' | transloco"
        />
      </nav>
      <header class="page-intro">
        <h1 class="page-title">{{ 'import.title' | transloco }}</h1>
        <p class="page-description">{{ 'import.intro' | transloco: { max: maxRows() } }}</p>
      </header>

      @switch (store.status()) {
        @case ('loading') {
          <div class="skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
            <p-skeleton height="8rem" />
          </div>
        }
        @case ('error') {
          <app-load-error
            [messageKey]="loadErrorKey()"
            [retryable]="!isNotFound(store.error()?.code ?? null)"
            (retry)="reopen()"
          />
        }
        @case ('ready') {
          @if (store.job(); as job) {
            @switch (job.status) {
              @case ('identifying') {
                <div class="panel progress gc-rise" role="status" aria-live="polite">
                  <h2 class="panel-title">{{ 'import.identifying' | transloco }}</h2>
                  <p-progressbar
                    [value]="percent(job.identifiedRows, job.totalRows)"
                    [attr.aria-label]="'import.identifying' | transloco"
                  />
                  <p class="hint">
                    {{
                      'import.progress'
                        | transloco: { done: job.identifiedRows, total: job.totalRows }
                    }}
                  </p>
                  <p class="hint">{{ 'import.identifyingHint' | transloco }}</p>
                </div>
              }
              @case ('review') {
                @if (job.ignoredColumns.length > 0) {
                  <p-message severity="info">
                    {{
                      'import.ignoredColumns'
                        | transloco: { columns: job.ignoredColumns.join(', ') }
                    }}
                  </p-message>
                }
                <div
                  class="filters"
                  role="group"
                  [attr.aria-label]="'import.filters.label' | transloco"
                >
                  @for (option of filters; track option) {
                    <button
                      type="button"
                      class="filter"
                      [class.filter--active]="filter() === option"
                      [attr.aria-pressed]="filter() === option"
                      (click)="setFilter(option)"
                    >
                      {{ 'import.filters.' + option | transloco }}
                      <span class="filter__count">{{ counts()?.[option] ?? 0 }}</span>
                    </button>
                  }
                </div>

                <ol class="rows">
                  @for (row of visibleRows(); track row.line) {
                    <li class="row gc-card panel" [class]="'row row--' + row.match">
                      <fieldset class="row__fieldset">
                        <legend class="row__legend">
                          <span class="row__line">{{
                            'import.line' | transloco: { line: row.line }
                          }}</span>
                          <span class="row__title">{{
                            row.title ?? row.barcode ?? ('import.noTitle' | transloco)
                          }}</span>
                          @if (row.platformText) {
                            <span class="row__platform">{{ row.platformText }}</span>
                          }
                          @if (row.purchasePrice; as price) {
                            <span class="row__price">{{
                              'import.price' | transloco: { price: money(price) }
                            }}</span>
                          }
                          <span class="row__badge">{{
                            'import.match.' + row.match | transloco
                          }}</span>
                        </legend>

                        @if (row.match === 'invalid') {
                          <ul class="issues">
                            @for (issue of row.issues; track issue.path + issue.code) {
                              <li>
                                <strong>{{ issueField(issue.path) }}</strong>:
                                {{ issueKey(issue.code) | transloco }}
                              </li>
                            }
                          </ul>
                        } @else {
                          @if (row.unmatchedReason) {
                            <p class="hint">
                              {{ 'import.unmatched.' + row.unmatchedReason | transloco }}
                            </p>
                          }
                          <div class="options">
                            @for (candidate of row.candidates; track candidate.externalId) {
                              <label class="option option--candidate">
                                <input
                                  type="radio"
                                  [name]="'row-' + row.line"
                                  [checked]="selectionValue(row) === key(candidate)"
                                  (change)="pick(row, candidateSelection(candidate))"
                                />
                                @if (candidate.coverUrl) {
                                  <img
                                    class="option__cover"
                                    [src]="candidate.coverUrl"
                                    alt=""
                                    loading="lazy"
                                    width="40"
                                    height="54"
                                  />
                                } @else {
                                  <span
                                    class="option__cover option__cover--empty"
                                    aria-hidden="true"
                                  ></span>
                                }
                                <span class="option__text">
                                  <span class="option__title">{{ candidate.title }}</span>
                                  @if (candidate.releaseYear) {
                                    <span class="option__meta">{{ candidate.releaseYear }}</span>
                                  }
                                </span>
                              </label>
                            }
                            @if (row.title) {
                              <label class="option">
                                <input
                                  type="radio"
                                  [name]="'row-' + row.line"
                                  [checked]="selectionValue(row) === 'manual'"
                                  (change)="pick(row, { kind: 'manual' })"
                                />
                                <span class="option__text">{{ 'import.manual' | transloco }}</span>
                              </label>
                            }
                            <label class="option">
                              <input
                                type="radio"
                                [name]="'row-' + row.line"
                                [checked]="selectionValue(row) === 'skip'"
                                (change)="pick(row, { kind: 'skip' })"
                              />
                              <span class="option__text">{{ 'import.skip' | transloco }}</span>
                            </label>
                          </div>
                        }
                      </fieldset>
                    </li>
                  }
                </ol>
                @if (hiddenRows() > 0) {
                  <p-button
                    icon="pi pi-chevron-down"
                    [label]="'import.showMore' | transloco: { count: hiddenRows() }"
                    [outlined]="true"
                    (onClick)="showMore()"
                  />
                }

                @if (store.actionError(); as error) {
                  <p-message severity="error">{{ errorKey(error.code) | transloco }}</p-message>
                }
                <div class="panel confirm gc-rise">
                  @if (undecidedRows() > 0) {
                    <fieldset class="confirm__unresolved">
                      <legend>
                        {{ 'import.unresolved' | transloco: { count: undecidedRows() } }}
                      </legend>
                      <label class="option">
                        <input
                          type="radio"
                          name="unresolved"
                          [checked]="unresolved() === 'manual'"
                          (change)="unresolved.set('manual')"
                        />
                        {{ 'import.unresolvedManual' | transloco }}
                      </label>
                      <label class="option">
                        <input
                          type="radio"
                          name="unresolved"
                          [checked]="unresolved() === 'skip'"
                          (change)="unresolved.set('skip')"
                        />
                        {{ 'import.unresolvedSkip' | transloco }}
                      </label>
                    </fieldset>
                  }
                  <p-button
                    icon="pi pi-check"
                    [label]="'import.confirm' | transloco: { count: toImport() }"
                    [loading]="store.busy()"
                    [disabled]="toImport() === 0"
                    (onClick)="confirm()"
                  />
                </div>
              }
              @case ('importing') {
                <div class="panel progress gc-rise" role="status" aria-live="polite">
                  <h2 class="panel-title">{{ 'import.importing' | transloco }}</h2>
                  <p-progressbar
                    [value]="percent(job.processedRows, job.totalRows)"
                    [attr.aria-label]="'import.importing' | transloco"
                  />
                  <p class="hint">
                    {{
                      'import.progress'
                        | transloco: { done: job.processedRows, total: job.totalRows }
                    }}
                  </p>
                </div>
              }
              @case ('completed') {
                <div class="panel result gc-rise" role="status">
                  <h2 class="panel-title">
                    {{ 'import.completed' | transloco: { count: job.importedRows } }}
                  </h2>
                  @if (job.failedRows > 0) {
                    <p>{{ 'import.failedRows' | transloco: { count: job.failedRows } }}</p>
                    <ul class="issues">
                      @for (row of failed(); track row.line) {
                        <li>
                          {{ 'import.line' | transloco: { line: row.line } }} · {{ row.title }}:
                          @for (issue of row.issues; track issue.path + issue.code) {
                            <span
                              >{{ issueField(issue.path) }} ({{ issueKey(issue.code) | transloco }})
                            </span>
                          }
                        </li>
                      }
                    </ul>
                  }
                  <div class="result__actions">
                    <a pButton [routerLink]="['/collections', collectionId()]"
                      ><i class="pi pi-arrow-right" aria-hidden="true"></i
                      >{{ 'import.seeCollection' | transloco }}</a
                    >
                    @if (job.undoableUntil) {
                      <p-button
                        icon="pi pi-undo"
                        [label]="'import.undo' | transloco"
                        severity="secondary"
                        [outlined]="true"
                        [loading]="store.busy()"
                        (onClick)="askUndo()"
                      />
                    }
                  </div>
                  @if (store.actionError(); as error) {
                    <p-message severity="error">{{ errorKey(error.code) | transloco }}</p-message>
                  }
                </div>
              }
              @case ('undone') {
                <div class="panel result gc-rise" role="status">
                  <h2 class="panel-title">{{ 'import.undone' | transloco }}</h2>
                  <div class="result__actions">
                    <p-button
                      icon="pi pi-refresh"
                      [label]="'import.again' | transloco"
                      (onClick)="restart()"
                    />
                  </div>
                </div>
              }
            }
          }
        }
        @default {
          <div class="panel upload gc-rise">
            <ol class="steps">
              <li>
                {{ 'import.step1' | transloco }}
                <p-button
                  [label]="'import.template' | transloco"
                  icon="pi pi-download"
                  [outlined]="true"
                  (onClick)="downloadTemplate()"
                />
              </li>
              <li>{{ 'import.step2' | transloco }}</li>
              <li>{{ 'import.step3' | transloco }}</li>
            </ol>
            <input
              #fileInput
              class="visually-hidden"
              type="file"
              accept=".csv,text/csv"
              [attr.aria-label]="'import.choose' | transloco"
              (change)="onFile(fileInput)"
            />
            <p-button
              [label]="'import.choose' | transloco"
              icon="pi pi-upload"
              [loading]="store.status() === 'uploading'"
              (onClick)="fileInput.click()"
            />
            @if (uploadErrorKey(); as key) {
              <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
            }
          </div>
        }
      }
      <p-confirmdialog />
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      max-width: var(--gc-page-medium);
      margin-inline: auto;
    }
    .page-intro {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .page-description,
    .hint {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .panel-title {
      margin: 0;
      font-size: 1.25rem;
    }
    .upload,
    .progress,
    .result,
    .confirm {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 1rem;
    }
    .progress {
      align-items: stretch;
    }
    .steps {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin: 0;
      padding-left: 1.25rem;
    }
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .filter {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
      padding: 0.25rem 1rem;
      border: var(--gc-outline);
      border-radius: 999px;
      background: var(--gc-card);
      color: inherit;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
      transition: transform 160ms var(--gc-ease-pop);
    }
    .filter:hover {
      transform: translateY(-1px);
    }
    .filter--active {
      background: var(--gc-grape);
      color: var(--gc-on-color);
    }
    .filter__count {
      font-variant-numeric: tabular-nums;
    }
    .rows {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .row {
      padding: 1rem 1.25rem;
    }
    .row--ambiguous {
      background: var(--gc-sun-tint);
    }
    .row--invalid {
      background: var(--gc-coral-tint);
    }
    .row__fieldset {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .row__legend {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.5rem;
      padding: 0;
    }
    .row__price {
      font-size: 0.875rem;
      font-variant-numeric: tabular-nums;
    }
    .row__line,
    .row__platform {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .row__title {
      font-family: var(--gc-font-display);
      font-weight: 800;
    }
    .row__badge {
      margin-left: auto;
      padding: 0.125rem 0.625rem;
      border: var(--gc-outline);
      border-radius: 999px;
      background: var(--gc-card);
      font-size: 0.8125rem;
      font-weight: 700;
    }
    .options {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .option {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
      padding: 0.25rem 0.75rem;
      border: 2px solid var(--gc-ink-soft);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      cursor: pointer;
    }
    .option:has(input:checked) {
      border-color: var(--gc-ink);
      box-shadow: var(--gc-shadow-pop);
    }
    .option input {
      accent-color: var(--gc-grape);
    }
    .option__cover {
      width: 40px;
      height: 54px;
      border-radius: 6px;
      object-fit: cover;
    }
    .option__cover--empty {
      display: inline-block;
      background: var(--gc-grape-tint);
    }
    .option__text {
      display: flex;
      flex-direction: column;
    }
    .option__title {
      font-weight: 700;
    }
    .option__meta {
      color: var(--p-text-muted-color);
      font-size: 0.8125rem;
    }
    .issues {
      margin: 0;
      padding-left: 1.25rem;
    }
    .confirm__unresolved {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .confirm__unresolved legend {
      margin-bottom: 0.5rem;
      font-weight: 700;
    }
    .result__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
    }
  `,
})
export class ImportPage implements OnInit {
  readonly collectionId = input.required<string>();
  /** Importación a retomar (parámetro `import` de la URL). */
  readonly import = input<string | undefined>();

  protected readonly store = inject(ImportStore);
  private readonly api = inject(ImportsApi);
  private readonly router = inject(Router);
  private readonly confirmation = inject(ConfirmationService);
  private readonly transloco = inject(TranslocoService);
  private readonly lang = injectActiveLang();

  protected readonly maxRows = computed(() =>
    new Intl.NumberFormat(this.lang()).format(IMPORT_MAX_ROWS),
  );
  protected readonly filters = ROW_FILTERS;
  protected readonly filter = signal<RowFilter>('all');
  protected readonly shown = signal(PAGE);
  protected readonly localFileProblem = signal<string | null>(null);
  protected readonly unresolved = signal<'manual' | 'skip'>('manual');
  protected readonly errorKey = errorKey;
  protected readonly money = (price: MinorMoney): string => formatMoney(price, this.lang());
  protected readonly isNotFound = isNotFound;
  protected readonly issueKey = issueKey;
  protected readonly issueField = issueField;
  protected readonly selectionValue = selectionValue;

  protected readonly counts = computed(() => {
    const job = this.store.job();
    return job ? rowCounts(job) : null;
  });
  private readonly filteredRows = computed(() => {
    const job = this.store.job();
    return job ? rowsFor(job, this.filter()) : [];
  });
  protected readonly visibleRows = computed(() => this.filteredRows().slice(0, this.shown()));
  protected readonly hiddenRows = computed(() =>
    Math.max(0, this.filteredRows().length - this.shown()),
  );
  protected readonly undecidedRows = computed(() => {
    const job = this.store.job();
    return job ? undecided(job) : 0;
  });
  protected readonly toImport = computed(() => {
    const job = this.store.job();
    return job ? rowsToImport(job, this.unresolved()) : 0;
  });
  protected readonly failed = computed(
    () => this.store.job()?.rows.filter((row) => row.outcome === 'failed') ?? [],
  );
  protected readonly uploadErrorKey = computed(() => {
    const local = this.localFileProblem();
    if (local) return fileErrorKey(local);
    const error = this.store.error();
    return error ? fileErrorKey(error.code, error.problem?.errors?.[0]?.code) : null;
  });
  protected readonly loadErrorKey = computed(() => errorKey(this.store.error()?.code ?? ''));

  ngOnInit(): void {
    this.store.init(this.collectionId());
    this.reopen();
  }

  protected reopen(): void {
    const importId = this.import();
    if (importId) void this.store.open(importId);
  }

  protected percent(done: number, total: number): number {
    return total > 0 ? Math.round((done / total) * 100) : 0;
  }

  protected key(candidate: ImportCandidate): string {
    return `${candidate.provider}:${candidate.externalId}`;
  }

  protected candidateSelection(candidate: ImportCandidate): ImportSelection {
    return { kind: 'candidate', provider: candidate.provider, externalId: candidate.externalId };
  }

  protected setFilter(filter: RowFilter): void {
    this.filter.set(filter);
    this.shown.set(PAGE);
  }

  protected showMore(): void {
    this.shown.update((count) => count + PAGE);
  }

  protected pick(row: ImportRow, selection: ImportSelection): void {
    void this.store.select(row.line, selection);
  }

  protected async onFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.store.clearError();
    const problem = importFileProblem(file);
    this.localFileProblem.set(problem);
    if (problem) return;
    const job = await this.store.upload(file);
    if (job) {
      void this.router.navigate([], { queryParams: { import: job.id }, replaceUrl: true });
    }
  }

  protected async confirm(): Promise<void> {
    await this.store.confirm(this.unresolved());
  }

  protected askUndo(): void {
    this.confirmation.confirm({
      header: this.transloco.translate('import.undoTitle'),
      message: this.transloco.translate('import.undoMessage', {
        count: this.store.job()?.importedRows ?? 0,
      }),
      acceptLabel: this.transloco.translate('import.undo'),
      rejectLabel: this.transloco.translate('common.cancel'),
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => void this.store.undo(),
    });
  }

  protected restart(): void {
    this.store.init(this.collectionId());
    void this.router.navigate([], { queryParams: { import: null }, replaceUrl: true });
  }

  protected async downloadTemplate(): Promise<void> {
    try {
      const blob = await firstValueFrom(this.api.template(this.collectionId()));
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${this.transloco.translate('import.templateFile')}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      this.localFileProblem.set(error instanceof ApiError ? error.code : 'unexpected_error');
    }
  }
}
