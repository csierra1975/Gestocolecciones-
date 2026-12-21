import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { debounceTime, Subject } from 'rxjs';
import type {
  MovieCandidate,
  MovieDetails,
} from '../../data-access/metadata/movie-metadata-api.service';
import { providerName } from './game-search.store';
import { MOVIE_SEARCH_MIN_LENGTH, MovieSearchStore } from './movie-search.store';
import { SEARCH_DEBOUNCE_MS } from './ui/item-filters.component';

/** Clave del aviso cuando el buscador de películas no puede responder. */
export function movieSearchErrorKey(code: string | null): string {
  if (code === 'metadata.not_configured') return 'items.movieSearch.notConfigured';
  if (code === 'too_many_requests' || code === 'metadata.rate_limited') {
    return 'items.search.busy';
  }
  return 'items.movieSearch.unavailable';
}

/**
 * Alta asistida de películas: busca por título (y año, para los remakes), primero en nuestro
 * catálogo y luego en TMDB, y emite la ficha de la elegida. Siempre cita a TMDB con un enlace
 * y su aviso (ADR 069). Si falla, avisa y el formulario manual sigue ahí.
 */
@Component({
  selector: 'app-movie-search',
  imports: [
    FormsModule,
    TranslocoPipe,
    ButtonModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SkeletonModule,
  ],
  providers: [MovieSearchStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="movie-search panel gc-rise" aria-labelledby="movie-search-title">
      <h2 id="movie-search-title" class="movie-search__title">
        {{ 'items.movieSearch.title' | transloco }}
      </h2>
      <p class="movie-search__hint">{{ 'items.movieSearch.hint' | transloco }}</p>
      <form class="movie-search__form" role="search" (submit)="$event.preventDefault()">
        <div class="movie-search__field">
          <label for="movie-search-text">{{ 'items.movieSearch.text' | transloco }}</label>
          <input
            pInputText
            id="movie-search-text"
            type="search"
            name="text"
            maxlength="100"
            autocomplete="off"
            [ngModel]="text()"
            (ngModelChange)="changeText($event)"
            [fluid]="true"
          />
        </div>
        <div class="movie-search__field">
          <label for="movie-search-year">{{ 'items.movieSearch.year' | transloco }}</label>
          <p-inputnumber
            inputId="movie-search-year"
            name="year"
            [useGrouping]="false"
            [min]="1870"
            [max]="2200"
            [ngModel]="year()"
            (ngModelChange)="changeYear($event)"
            [fluid]="true"
          />
        </div>
      </form>

      <div aria-live="polite" class="movie-search__results">
        @switch (store.status()) {
          @case ('loading') {
            <div
              class="movie-search__skeleton"
              role="status"
              [attr.aria-label]="'common.loading' | transloco"
            >
              <p-skeleton height="4.5rem" />
              <p-skeleton height="4.5rem" />
            </div>
          }
          @case ('error') {
            <p-message severity="warn">{{ errorKey() | transloco }}</p-message>
          }
          @case ('ready') {
            @if (store.source() === 'catalog') {
              <p class="movie-search__hint">{{ 'items.movieSearch.fromCatalog' | transloco }}</p>
            }
            @if (store.results().length === 0) {
              <p class="movie-search__hint">{{ 'items.movieSearch.empty' | transloco }}</p>
            } @else {
              <ul class="movie-search__list">
                @for (movie of store.results(); track movie.externalId) {
                  <li class="candidate">
                    @if (movie.posterUrl) {
                      <img
                        class="candidate__poster"
                        [src]="movie.posterUrl"
                        alt=""
                        loading="lazy"
                        width="56"
                        height="84"
                      />
                    } @else {
                      <span
                        class="candidate__poster candidate__poster--empty"
                        aria-hidden="true"
                      ></span>
                    }
                    <div class="candidate__body">
                      <span class="candidate__title">{{ movie.title }}</span>
                      <span class="candidate__meta">
                        @if (movie.releaseYear) {
                          <span>{{ movie.releaseYear }}</span>
                        }
                        @if (movie.originalTitle) {
                          <span>{{ movie.originalTitle }}</span>
                        }
                      </span>
                      <a
                        class="candidate__source"
                        [href]="movie.sourceUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {{ 'items.search.viewAt' | transloco: { provider: provider() } }}
                      </a>
                    </div>
                    <p-button
                      [label]="'items.movieSearch.use' | transloco"
                      [ariaLabel]="('items.movieSearch.use' | transloco) + ': ' + movie.title"
                      [loading]="store.picking() === movie.externalId"
                      [disabled]="store.picking() !== null"
                      (onClick)="pick(movie)"
                    />
                  </li>
                }
              </ul>
              @if (store.errorCode(); as code) {
                <p-message severity="warn">{{ pickErrorKey(code) | transloco }}</p-message>
              }
            }
            @if (store.source() === 'catalog') {
              <p-button
                type="button"
                [text]="true"
                icon="pi pi-search"
                [label]="'items.movieSearch.searchProvider' | transloco: { provider: provider() }"
                (onClick)="searchProvider()"
              />
            }
            @if (store.results().length > 0) {
              <p class="movie-search__attribution">
                {{ 'items.search.attribution' | transloco: { provider: provider() } }}.
                {{ 'items.movieSearch.tmdbNotice' | transloco }}
              </p>
            }
          }
        }
      </div>
    </section>
  `,
  styles: `
    .movie-search {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1.25rem 1.5rem 1.5rem;
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
    }
    .movie-search__title {
      margin: 0;
      font-size: 1.375rem;
    }
    .movie-search__hint,
    .movie-search__attribution {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .movie-search__attribution {
      margin-top: 0.75rem;
      font-size: 0.875rem;
    }
    .movie-search__form {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(0, 1fr);
      gap: 1rem;
    }
    .movie-search__field {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      min-width: 0;
    }
    .movie-search__results {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      align-items: stretch;
    }
    .movie-search__results p-button {
      align-self: flex-start;
    }
    .movie-search__skeleton,
    .movie-search__list {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .movie-search__list {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .candidate {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      gap: 1rem;
      padding: 0.75rem;
      border: var(--gc-outline);
      border-radius: var(--p-content-border-radius);
      background: var(--gc-paper);
    }
    .candidate__poster {
      display: block;
      width: 3.5rem;
      aspect-ratio: 2 / 3;
      border: var(--gc-outline);
      border-radius: var(--p-border-radius-sm);
      object-fit: cover;
      background: var(--gc-grape-tint);
    }
    .candidate__body {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      min-width: 0;
    }
    .candidate__title {
      font-family: var(--gc-font-display);
      font-size: 1.125rem;
      font-weight: 800;
      overflow-wrap: break-word;
    }
    .candidate__meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      color: var(--p-text-muted-color);
    }
    .candidate__source {
      align-self: flex-start;
      font-size: 0.875rem;
    }
    @media (max-width: 599px) {
      .movie-search__form {
        grid-template-columns: minmax(0, 1fr);
      }
      .candidate {
        grid-template-columns: auto minmax(0, 1fr);
      }
      .candidate p-button {
        grid-column: 1 / -1;
      }
    }
  `,
})
export class MovieSearchComponent {
  readonly picked = output<MovieDetails>();

  protected readonly store = inject(MovieSearchStore);
  protected readonly text = signal('');
  protected readonly year = signal<number | null>(null);
  protected readonly provider = computed(() => providerName(this.store.provider() ?? 'tmdb'));
  protected readonly errorKey = computed(() => movieSearchErrorKey(this.store.errorCode()));
  protected readonly pickErrorKey = movieSearchErrorKey;

  private readonly typed = new Subject<string>();

  constructor() {
    this.typed
      .pipe(debounceTime(SEARCH_DEBOUNCE_MS), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((text) => void this.store.search(text, this.year()));
  }

  protected changeText(text: string): void {
    this.text.set(text);
    if (text.trim().length < MOVIE_SEARCH_MIN_LENGTH) this.store.clear();
    this.typed.next(text);
  }

  protected changeYear(year: number | null): void {
    this.year.set(year);
    void this.store.search(this.text(), year);
  }

  protected searchProvider(): void {
    void this.store.searchProvider(this.text(), this.year());
  }

  protected async pick(movie: MovieCandidate): Promise<void> {
    const details = await this.store.pick(movie);
    if (details) this.picked.emit(details);
  }
}
