import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { firstValueFrom } from 'rxjs';
import { featureErrorKey } from '../../core/http/feature-error-key';
import { NewsApi, type NewsSource } from '../../data-access/news/news-api.service';
import { relativeTime } from '../../shared/format/relative-time';
import { SUGGESTED_SOURCES } from './suggested-sources';
import { BackLinkComponent } from '../../shared/ui/back-link.component';

/** Fuentes de noticias (`/news/sources`): alta, descarga manual y baja. Solo administración. */
@Component({
  selector: 'app-news-sources-page',
  imports: [FormsModule, TranslocoPipe, ButtonModule, MessageModule, BackLinkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <app-back-link link="/news" [label]="'news.sources.back' | transloco" />
      <h1 class="page-title">{{ 'news.sources.title' | transloco }}</h1>
      <p class="page-intro">{{ 'news.sources.intro' | transloco }}</p>

      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }
      @if (notice(); as text) {
        <p-message severity="success" role="status">{{ text }}</p-message>
      }

      @if (suggestions().length > 0) {
        <section class="panel suggested" aria-labelledby="suggested-title">
          <h2 id="suggested-title">{{ 'news.sources.suggested' | transloco }}</h2>
          <div class="actions">
            @for (s of suggestions(); track s.url) {
              <p-button
                icon="pi pi-plus"
                [outlined]="true"
                [label]="'news.sources.addSuggested' | transloco: { name: s.name }"
                [disabled]="sending()"
                (onClick)="addSource(s.name, s.url)"
              />
            }
          </div>
        </section>
      }

      <form class="form panel" (ngSubmit)="add()">
        <label for="source-name">{{ 'news.sources.name' | transloco }}</label>
        <input
          id="source-name"
          name="name"
          type="text"
          maxlength="160"
          [ngModel]="name()"
          (ngModelChange)="name.set($event)"
        />
        <label for="source-url">{{ 'news.sources.url' | transloco }}</label>
        <input
          id="source-url"
          name="url"
          type="url"
          maxlength="500"
          placeholder="https://"
          [ngModel]="url()"
          (ngModelChange)="url.set($event)"
        />
        <p class="hint">{{ 'news.sources.hint' | transloco }}</p>
        <p-button
          icon="pi pi-plus"
          type="submit"
          [label]="'news.sources.add' | transloco"
          [loading]="sending()"
        />
      </form>

      @if (sources(); as list) {
        @if (list.length === 0) {
          <p class="panel">{{ 'news.sources.empty' | transloco }}</p>
        }
        <ul class="entries">
          @for (source of list; track source.id) {
            <li class="entry gc-card">
              <strong>{{ source.name }}</strong>
              <span class="entry__url">{{ source.url }}</span>
              <span class="entry__meta">
                @if (source.lastError; as code) {
                  {{
                    'news.sources.failing' | transloco: { code, count: source.consecutiveFailures }
                  }}
                } @else if (source.lastFetchedAt; as at) {
                  {{ 'news.sources.lastFetched' | transloco: { when: when(at) } }}
                } @else {
                  {{ 'news.sources.never' | transloco }}
                }
              </span>
              <div class="actions">
                <p-button
                  icon="pi pi-refresh"
                  [label]="'news.sources.refresh' | transloco"
                  [outlined]="true"
                  [loading]="busy() === source.id"
                  (onClick)="refresh(source)"
                />
                <p-button
                  icon="pi pi-trash"
                  severity="danger"
                  [outlined]="true"
                  [label]="'news.sources.delete' | transloco"
                  [loading]="busy() === source.id"
                  (onClick)="remove(source)"
                />
              </div>
            </li>
          }
        </ul>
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
    .page-intro,
    .hint,
    .entry__meta {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .suggested h2 {
      margin: 0 0 0.75rem;
      font-size: 1.125rem;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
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
      gap: 0.375rem;
      padding: 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      overflow-wrap: anywhere;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
    }
  `,
})
export class NewsSourcesPage {
  private readonly api = inject(NewsApi);
  private readonly transloco = inject(TranslocoService);

  protected readonly sources = signal<NewsSource[] | null>(null);
  protected readonly name = signal('');
  protected readonly url = signal('');
  protected readonly sending = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  /** Las recomendadas que todavía no están dadas de alta. */
  protected readonly suggestions = computed(() => {
    const list = this.sources();
    if (!list) return [];
    const taken = new Set(list.map((s) => s.url));
    return SUGGESTED_SOURCES.filter((s) => !taken.has(s.url));
  });

  constructor() {
    void this.load();
  }

  protected when(iso: string): string {
    return relativeTime(iso, this.transloco.getActiveLang());
  }

  private async load(): Promise<void> {
    try {
      this.sources.set((await firstValueFrom(this.api.sources())).items);
    } catch (error) {
      this.sources.set([]);
      this.errorKey.set(errorKeyOf(error));
    }
  }

  protected async add(): Promise<void> {
    if (await this.addSource(this.name(), this.url())) {
      this.name.set('');
      this.url.set('');
    }
  }

  protected async addSource(name: string, url: string): Promise<boolean> {
    this.sending.set(true);
    this.errorKey.set(null);
    this.notice.set(null);
    try {
      const created = await firstValueFrom(this.api.createSource(name, url));
      this.sources.update((list) => [...(list ?? []), created]);
      return true;
    } catch (error) {
      this.errorKey.set(errorKeyOf(error));
      return false;
    } finally {
      this.sending.set(false);
    }
  }

  protected async refresh(source: NewsSource): Promise<void> {
    await this.act(source, async () => {
      const result = await firstValueFrom(this.api.refreshSource(source.id));
      this.sources.update((list) =>
        (list ?? []).map((s) => (s.id === source.id ? result.source : s)),
      );
      this.notice.set(this.transloco.translate('news.sources.added', { count: result.added }));
    });
  }

  protected async remove(source: NewsSource): Promise<void> {
    await this.act(source, async () => {
      await firstValueFrom(this.api.removeSource(source.id));
      this.sources.update((list) => (list ?? []).filter((s) => s.id !== source.id));
    });
  }

  private async act(source: NewsSource, action: () => Promise<void>): Promise<void> {
    this.busy.set(source.id);
    this.errorKey.set(null);
    this.notice.set(null);
    try {
      await action();
    } catch (error) {
      this.errorKey.set(errorKeyOf(error));
    } finally {
      this.busy.set(null);
    }
  }
}

/** Un error de campo da su motivo concreto; si no, el código del problema. */
function errorKeyOf(error: unknown): string {
  return featureErrorKey('news', error);
}
