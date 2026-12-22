import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  type OnInit,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { EXPORT_DOWNLOAD_HOURS } from '@gestocolecciones/contracts';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { injectActiveLang } from '../../core/i18n/active-lang';
import type { ExportFormat } from '../../data-access/exports/exports-api.service';
import { errorKey } from './feedback';
import { ExportStore } from './export.store';

const FORMATS: readonly { value: ExportFormat; icon: string }[] = [
  { value: 'csv', icon: 'pi pi-table' },
  { value: 'json', icon: 'pi pi-code' },
];

/**
 * Exportar la colección (`/collections/:collectionId/export`): elegir CSV o JSON, esperar a que
 * se prepare en segundo plano y descargarlo.
 */
@Component({
  selector: 'app-export-page',
  imports: [RouterLink, TranslocoPipe, ButtonModule, MessageModule, ProgressBarModule],
  providers: [ExportStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <nav [attr.aria-label]="'common.breadcrumb' | transloco">
        <a class="back-link" [routerLink]="['/collections', collectionId()]">{{
          'collections.items.back' | transloco
        }}</a>
      </nav>
      <header class="page-intro">
        <h1 class="page-title">{{ 'export.title' | transloco }}</h1>
        <p class="page-description">{{ 'export.intro' | transloco }}</p>
      </header>

      <fieldset class="formats">
        <legend class="formats__legend">{{ 'export.format' | transloco }}</legend>
        @for (option of formats; track option.value) {
          <label class="format panel">
            <input
              type="radio"
              name="format"
              [value]="option.value"
              [checked]="format() === option.value"
              (change)="format.set(option.value)"
            />
            <i [class]="option.icon + ' format__icon'" aria-hidden="true"></i>
            <span class="format__text">
              <span class="format__title">{{ 'export.formats.' + option.value | transloco }}</span>
              <span class="format__hint">{{
                'export.formats.' + option.value + 'Hint' | transloco
              }}</span>
            </span>
          </label>
        }
      </fieldset>

      <div class="actions">
        <p-button
          styleClass="gc-has-icon"
          [label]="'export.start' | transloco"
          icon="pi pi-download"
          [loading]="store.starting()"
          [disabled]="preparing()"
          (onClick)="start()"
        />
      </div>

      @if (store.job(); as job) {
        <div class="panel status gc-rise" role="status" aria-live="polite">
          @switch (job.status) {
            @case ('preparing') {
              <h2 class="panel-title">{{ 'export.preparing' | transloco }}</h2>
              <p-progressbar
                mode="indeterminate"
                [attr.aria-label]="'export.preparing' | transloco"
              />
            }
            @case ('ready') {
              <h2 class="panel-title">
                {{ 'export.ready' | transloco: { count: job.itemCount ?? 0 } }}
              </h2>
              <p class="hint">
                {{ 'export.expires' | transloco: { hours: hours, time: expiresAt() } }}
              </p>
              <p-button
                styleClass="gc-has-icon"
                [label]="'export.download' | transloco: { file: job.fileName }"
                icon="pi pi-file-export"
                [loading]="store.downloading()"
                (onClick)="download()"
              />
            }
            @case ('failed') {
              <h2 class="panel-title">{{ 'export.failed' | transloco }}</h2>
              <p class="hint">{{ 'export.failedHint' | transloco }}</p>
            }
          }
        </div>
      }
      @if (store.error(); as error) {
        <p-message severity="error" role="alert">{{ errorKey(error.code) | transloco }}</p-message>
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      max-width: 56rem;
      margin-inline: auto;
    }
    .back-link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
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
    .formats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
      gap: 1rem;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .formats__legend {
      margin-bottom: 0.75rem;
      padding: 0;
      font-weight: 700;
    }
    .format {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
      padding: 1rem 1.25rem;
      border: 2px solid var(--gc-ink-soft);
      cursor: pointer;
      transition: transform 160ms var(--gc-ease-pop);
    }
    .format:hover {
      transform: translateY(-1px);
    }
    .format:has(input:checked) {
      border-color: var(--gc-ink);
      background: var(--gc-grape-tint);
      box-shadow: var(--gc-shadow-pop);
    }
    .format input {
      margin-top: 0.25rem;
      accent-color: var(--gc-grape);
    }
    .format__icon {
      margin-top: 0.125rem;
      font-size: 1.5rem;
      color: var(--gc-grape);
    }
    .format__text {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .format__title {
      font-family: var(--gc-font-display);
      font-weight: 800;
    }
    .format__hint {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
    .status {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 1rem;
    }
    .status p-progressbar {
      align-self: stretch;
    }
    @media (prefers-reduced-motion: reduce) {
      .format {
        transition: none;
      }
    }
  `,
})
export class ExportPage implements OnInit {
  readonly collectionId = input.required<string>();

  protected readonly store = inject(ExportStore);
  private readonly lang = injectActiveLang();

  protected readonly formats = FORMATS;
  protected readonly hours = EXPORT_DOWNLOAD_HOURS;
  protected readonly format = signal<ExportFormat>('csv');
  protected readonly errorKey = errorKey;
  protected readonly preparing = computed(() => this.store.job()?.status === 'preparing');
  protected readonly expiresAt = computed(() => {
    const expires = this.store.job()?.expiresAt;
    return expires
      ? new Intl.DateTimeFormat(this.lang(), { dateStyle: 'medium', timeStyle: 'short' }).format(
          new Date(expires),
        )
      : '';
  });

  ngOnInit(): void {
    this.store.init(this.collectionId());
  }

  protected start(): void {
    void this.store.start(this.format());
  }

  protected async download(): Promise<void> {
    const fileName = this.store.job()?.fileName;
    const blob = await this.store.file();
    if (!blob || !fileName) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }
}
