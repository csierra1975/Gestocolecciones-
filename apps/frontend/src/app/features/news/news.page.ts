import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../../core/auth/session.store';
import { NewsApi, type NewsEntry } from '../../data-access/news/news-api.service';
import { relativeTime } from '../../shared/format/relative-time';

/** Noticias de prensa (`/news`): título, resumen y enlace al original, sin vistas previas. */
@Component({
  selector: 'app-news-page',
  imports: [RouterLink, TranslocoPipe, ButtonModule, MessageModule, SkeletonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header>
        <h1 class="page-title">{{ 'news.title' | transloco }}</h1>
        <p class="page-intro">{{ 'news.intro' | transloco }}</p>
        @if (session.isAdmin()) {
          <a pButton severity="contrast" [outlined]="true" routerLink="/news/sources"
            ><i class="pi pi-cog" aria-hidden="true"></i>{{ 'news.manageSources' | transloco }}</a
          >
        }
      </header>

      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }

      @if (items(); as list) {
        @if (list.length === 0 && !errorKey()) {
          <p class="panel">{{ 'news.empty' | transloco }}</p>
        }
        <ol class="entries">
          @for (item of list; track item.id) {
            <li class="entry gc-card">
              <h2 class="entry__title">
                <a [href]="item.url" target="_blank" rel="noopener noreferrer">{{ item.title }}</a>
              </h2>
              @if (item.summary) {
                <p class="entry__summary">{{ item.summary }}</p>
              }
              <p class="entry__meta">
                {{ item.source.name }} ·
                @if (item.author) {
                  {{ item.author }} ·
                }
                <time [attr.datetime]="item.publishedAt">{{ when(item.publishedAt) }}</time>
              </p>
            </li>
          }
        </ol>
        @if (cursor(); as next) {
          <p-button
            icon="pi pi-chevron-down"
            [label]="'collections.items.loadMore' | transloco"
            [outlined]="true"
            (onClick)="load(next)"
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
      margin: 0 0 0.5rem;
      color: var(--p-text-muted-color);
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
    .entry p,
    .entry h2 {
      margin: 0;
    }
    .entry__title {
      font-size: 1.125rem;
    }
    .entry__meta {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
  `,
})
export class NewsPage {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(NewsApi);
  private readonly transloco = inject(TranslocoService);

  protected readonly items = signal<NewsEntry[] | null>(null);
  protected readonly cursor = signal<string | null>(null);
  protected readonly errorKey = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  protected when(iso: string): string {
    return relativeTime(iso, this.transloco.getActiveLang());
  }

  protected async load(cursor?: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.list(cursor));
      this.items.update((current) => [...(cursor ? (current ?? []) : []), ...page.items]);
      this.cursor.set(page.nextCursor);
    } catch {
      this.items.update((current) => current ?? []);
      this.errorKey.set('news.errors.load_failed');
    }
  }
}
