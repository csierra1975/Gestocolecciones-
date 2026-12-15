import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { debounceTime, Subject } from 'rxjs';
import type { Platform } from '../../data-access/collections/collections-api.service';
import type { GameCandidate, GameDetails } from '../../data-access/metadata/metadata-api.service';
import {
  GAME_SEARCH_MIN_LENGTH,
  GameSearchStore,
  providerName,
  searchErrorKey,
} from './game-search.store';
import { SEARCH_DEBOUNCE_MS } from './ui/item-filters.component';

/** Juego elegido en el buscador, con la plataforma con la que se buscó. */
export interface PickedGame {
  readonly details: GameDetails;
  readonly platformId: string | null;
}

/**
 * Alta asistida: busca un juego en el proveedor de metadatos (espera de 300 ms), muestra los
 * candidatos con portada y emite la ficha del elegido para precargar el formulario. Siempre
 * cita al proveedor con un enlace (ADR 028). Si falla, avisa y el formulario manual sigue ahí.
 */
@Component({
  selector: 'app-game-search',
  imports: [
    FormsModule,
    TranslocoPipe,
    ButtonModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    SkeletonModule,
  ],
  providers: [GameSearchStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="game-search panel gc-rise" aria-labelledby="game-search-title">
      <h2 id="game-search-title" class="game-search__title">
        {{ 'items.search.title' | transloco }}
      </h2>
      <p class="game-search__hint">{{ 'items.search.hint' | transloco }}</p>
      <form class="game-search__form" role="search" (submit)="$event.preventDefault()">
        <div class="game-search__field game-search__field--text">
          <label for="game-search-text">{{ 'items.search.text' | transloco }}</label>
          <input
            pInputText
            id="game-search-text"
            type="search"
            name="text"
            maxlength="100"
            autocomplete="off"
            [ngModel]="text()"
            (ngModelChange)="changeText($event)"
            [fluid]="true"
          />
        </div>
        <div class="game-search__field">
          <label id="game-search-platform-label" for="game-search-platform">{{
            'items.search.platform' | transloco
          }}</label>
          <p-select
            inputId="game-search-platform"
            name="platform"
            [options]="platformOptions()"
            optionValue="id"
            optionLabel="name"
            [ngModel]="platformId()"
            (ngModelChange)="changePlatform($event)"
            [showClear]="true"
            [filter]="true"
            filterBy="name"
            [placeholder]="'items.filters.all' | transloco"
            ariaLabelledBy="game-search-platform-label"
            [fluid]="true"
          />
        </div>
      </form>

      <div aria-live="polite" class="game-search__results">
        @switch (store.status()) {
          @case ('loading') {
            <div
              class="game-search__skeleton"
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
            @if (store.results().length === 0) {
              <p class="game-search__empty">{{ 'items.search.empty' | transloco }}</p>
            } @else {
              <ul class="game-search__list">
                @for (game of store.results(); track game.externalId) {
                  <li class="candidate">
                    @if (game.coverUrl) {
                      <img
                        class="candidate__cover"
                        [src]="game.coverUrl"
                        alt=""
                        loading="lazy"
                        width="56"
                        height="75"
                      />
                    } @else {
                      <span
                        class="candidate__cover candidate__cover--empty"
                        aria-hidden="true"
                      ></span>
                    }
                    <div class="candidate__body">
                      <span class="candidate__title">{{ game.title }}</span>
                      <span class="candidate__meta">
                        @if (game.releaseYear) {
                          <span>{{ game.releaseYear }}</span>
                        }
                        @if (platformNames(game); as names) {
                          <span>{{ names }}</span>
                        }
                      </span>
                      <a
                        class="candidate__source"
                        [href]="game.sourceUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {{ 'items.search.viewAt' | transloco: { provider: provider() } }}
                      </a>
                    </div>
                    <p-button
                      [label]="'items.search.use' | transloco"
                      [ariaLabel]="('items.search.use' | transloco) + ': ' + game.title"
                      [loading]="store.picking() === game.externalId"
                      [disabled]="store.picking() !== null"
                      (onClick)="pick(game)"
                    />
                  </li>
                }
              </ul>
              @if (store.errorCode(); as code) {
                <p-message severity="warn">{{ pickErrorKey(code) | transloco }}</p-message>
              }
              <p class="game-search__attribution">
                {{ 'items.search.attribution' | transloco: { provider: provider() } }}
              </p>
            }
          }
        }
      </div>
    </section>
  `,
  styles: `
    .game-search {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1.25rem 1.5rem 1.5rem;
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
    }
    .game-search__title {
      margin: 0;
      font-size: 1.375rem;
    }
    .game-search__hint {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .game-search__form {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
      gap: 1rem;
    }
    .game-search__field {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      min-width: 0;
    }
    .game-search__skeleton,
    .game-search__list {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .game-search__list {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .game-search__empty,
    .game-search__attribution {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .game-search__attribution {
      margin-top: 0.75rem;
      font-size: 0.875rem;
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
    .candidate__cover {
      display: block;
      width: 3.5rem;
      aspect-ratio: 3 / 4;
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
      .game-search__form {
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
export class GameSearchComponent {
  readonly platforms = input<readonly Platform[]>([]);
  readonly picked = output<PickedGame>();

  protected readonly store = inject(GameSearchStore);
  protected readonly text = signal('');
  protected readonly platformId = signal<string | null>(null);
  protected readonly platformOptions = computed(() => [...this.platforms()]);
  protected readonly provider = computed(() => providerName(this.store.provider()));
  protected readonly errorKey = computed(() => searchErrorKey(this.store.errorCode()));
  protected readonly pickErrorKey = searchErrorKey;

  private readonly platformNamesById = computed(
    () => new Map(this.platforms().map((platform) => [platform.id, platform.name])),
  );
  private readonly typed = new Subject<string>();

  constructor() {
    this.typed
      .pipe(debounceTime(SEARCH_DEBOUNCE_MS), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((text) => void this.store.search(text, this.platformId()));
  }

  protected changeText(text: string): void {
    this.text.set(text);
    if (text.trim().length < GAME_SEARCH_MIN_LENGTH) this.store.clear();
    this.typed.next(text);
  }

  protected changePlatform(platformId: string | null): void {
    this.platformId.set(platformId);
    void this.store.search(this.text(), platformId);
  }

  protected platformNames(game: GameCandidate): string {
    const names = this.platformNamesById();
    return game.platformIds.flatMap((id) => names.get(id) ?? []).join(', ');
  }

  protected async pick(game: GameCandidate): Promise<void> {
    const details = await this.store.pick(game);
    if (details) this.picked.emit({ details, platformId: this.platformId() });
  }
}
