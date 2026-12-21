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
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { debounceTime, firstValueFrom, Subject } from 'rxjs';
import type { Platform } from '../../data-access/collections/collections-api.service';
import type {
  GameCandidate,
  GameDetails,
  VoiceCopyHints,
} from '../../data-access/metadata/metadata-api.service';
import {
  coverErrorKey,
  GAME_SEARCH_MAX_TAGS,
  GAME_SEARCH_MIN_LENGTH,
  GameSearchStore,
  providerName,
  searchErrorKey,
  voiceErrorKey,
} from './game-search.store';
import { BarcodesApi } from '../../data-access/barcodes/barcodes-api.service';
import { MetadataApi } from '../../data-access/metadata/metadata-api.service';
import { BarcodeScannerComponent } from '../../shared/ui/barcode-scanner.component';
import { CoverPhotoPickerComponent } from '../../shared/ui/cover-photo-picker.component';
import { VoiceRecorderComponent } from '../../shared/ui/voice-recorder.component';
import { toApiError } from './feedback';
import { SEARCH_DEBOUNCE_MS } from './ui/item-filters.component';

/** Juego elegido en el buscador, con la plataforma con la que se buscó. */
export interface PickedGame {
  readonly details: GameDetails;
  readonly platformId: string | null;
  /** Foto de la portada con la que se identificó, por si se quiere guardar en el ítem. */
  readonly photo: Blob | null;
  /** Datos de la copia dichos al dictar el juego (formato, estado, edición), para precargarlos. */
  readonly copy: VoiceCopyHints | null;
}

/**
 * Alta asistida: busca un juego en el proveedor de metadatos (espera de 300 ms), muestra los
 * candidatos con portada y emite la ficha del elegido para precargar el formulario. Siempre
 * cita al proveedor con un enlace (ADR 028). Si falla, avisa y el formulario manual sigue ahí.
 */
@Component({
  selector: 'app-game-search',
  imports: [
    BarcodeScannerComponent,
    CoverPhotoPickerComponent,
    FormsModule,
    TranslocoPipe,
    ButtonModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    SkeletonModule,
    VoiceRecorderComponent,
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

      <div class="game-search__scan">
        <p-button
          type="button"
          icon="pi pi-barcode"
          [text]="true"
          [label]="(scanOpen() ? 'items.search.scan.close' : 'items.search.scan.open') | transloco"
          [attr.aria-expanded]="scanOpen()"
          (onClick)="scanOpen.set(!scanOpen())"
        />
        @if (scanOpen()) {
          <app-barcode-scanner (code)="onCode($event)" />
        }
        <div aria-live="polite">
          @if (scanMessageKey(); as key) {
            <p-message [severity]="scanSeverity()">{{ key | transloco }}</p-message>
          }
        </div>
      </div>

      <div class="game-search__cover">
        <h3 class="game-search__subtitle">{{ 'items.search.cover.title' | transloco }}</h3>
        <app-cover-photo-picker
          [busy]="store.cover() === 'reading'"
          (photo)="onCoverPhoto($event)"
        />
        <div aria-live="polite">
          @switch (store.cover()) {
            @case ('reading') {
              <p class="game-search__hint" role="status">
                {{ 'items.search.cover.reading' | transloco }}
              </p>
            }
            @case ('error') {
              <p-message severity="warn">{{
                coverErrorKey(store.coverErrorCode()) | transloco
              }}</p-message>
            }
            @case ('done') {
              @if (store.coverTitles().length === 0) {
                <p-message severity="info">{{ 'items.search.cover.noText' | transloco }}</p-message>
              } @else {
                <p class="game-search__hint">
                  {{ 'items.search.cover.read' | transloco: { text: text() } }}
                </p>
              }
            }
          }
        </div>
        @if (otherCoverTitles().length > 0) {
          <div class="game-search__alternatives">
            <span>{{ 'items.search.cover.tryOther' | transloco }}</span>
            @for (title of otherCoverTitles(); track title) {
              <p-button
                type="button"
                size="small"
                [outlined]="true"
                [label]="title"
                (onClick)="searchCoverTitle(title)"
              />
            }
          </div>
        }
      </div>

      <div class="game-search__cover">
        <h3 class="game-search__subtitle">{{ 'items.search.voice.title' | transloco }}</h3>
        <app-voice-recorder [busy]="store.voice() === 'listening'" (audio)="onVoice($event)" />
        <div aria-live="polite">
          @switch (store.voice()) {
            @case ('listening') {
              <p class="game-search__hint" role="status">
                {{ 'items.search.voice.listening' | transloco }}
              </p>
            }
            @case ('error') {
              <p-message severity="warn">{{
                voiceErrorKey(store.voiceErrorCode()) | transloco
              }}</p-message>
            }
            @case ('done') {
              @if (store.voiceResult(); as heard) {
                <p class="game-search__hint">
                  {{ 'items.search.voice.heard' | transloco: { text: heard.transcript } }}
                </p>
                @if (!heard.query) {
                  <p-message severity="info">{{
                    'items.search.voice.noTitle' | transloco
                  }}</p-message>
                }
                @if (voiceDetails(); as details) {
                  <p class="game-search__hint">
                    {{ 'items.search.voice.details' | transloco: { details } }}
                  </p>
                }
              }
            }
          }
        </div>
      </div>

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
            @if (store.suggestedTags().length > 0) {
              <div
                class="game-search__tags"
                role="group"
                aria-labelledby="game-search-tags-title"
                aria-describedby="game-search-tags-hint"
              >
                <h3 id="game-search-tags-title" class="game-search__subtitle">
                  {{ 'items.search.tags.title' | transloco }}
                </h3>
                <p id="game-search-tags-hint" class="game-search__hint">
                  {{ 'items.search.tags.hint' | transloco }}
                </p>
                <div class="game-search__chips">
                  @for (tag of store.suggestedTags(); track tag) {
                    <p-button
                      type="button"
                      size="small"
                      [rounded]="true"
                      [outlined]="!isChosen(tag)"
                      [icon]="isChosen(tag) ? 'pi pi-check' : undefined"
                      [label]="tag"
                      [attr.aria-pressed]="isChosen(tag)"
                      [disabled]="!isChosen(tag) && store.tags().length >= maxTags"
                      (onClick)="toggleTag(tag)"
                    />
                  }
                  @if (store.tags().length > 0) {
                    <p-button
                      type="button"
                      size="small"
                      icon="pi pi-times"
                      [text]="true"
                      [label]="'items.search.tags.clear' | transloco"
                      (onClick)="clearTags()"
                    />
                  }
                </div>
              </div>
            }
            @if (store.results().length === 0) {
              <p class="game-search__empty">
                {{
                  (store.tags().length > 0 ? 'items.search.tags.empty' : 'items.search.empty')
                    | transloco
                }}
              </p>
            } @else {
              @if (store.fromCatalog()) {
                <p class="game-search__hint">{{ 'items.search.fromCatalog' | transloco }}</p>
              }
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
                      @if (game.tags.length > 0) {
                        <span class="candidate__tags">
                          <span class="visually-hidden"
                            >{{ 'items.search.tags.label' | transloco }}:</span
                          >
                          {{ game.tags.slice(0, candidateTags).join(' · ') }}
                        </span>
                      }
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
              @if (store.fromCatalog()) {
                <p-button
                  type="button"
                  icon="pi pi-search"
                  [text]="true"
                  [label]="'items.search.searchOutside' | transloco"
                  (onClick)="searchOutside()"
                />
              }
            }
          }
        }
      </div>
    </section>
  `,
  styles: `
    .game-search__cover {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      align-items: flex-start;
    }
    .game-search__subtitle {
      margin: 0;
      font-size: 1.0625rem;
    }
    .game-search__alternatives {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .game-search__scan {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      align-items: flex-start;
    }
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
    .game-search__tags {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }
    .game-search__chips {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .candidate__tags {
      font-size: 0.875rem;
      color: var(--p-text-muted-color);
      overflow-wrap: anywhere;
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
  protected readonly coverErrorKey = coverErrorKey;
  protected readonly maxTags = GAME_SEARCH_MAX_TAGS;
  /** Etiquetas que se ven en cada candidato: las primeras (géneros y temas) bastan para distinguir. */
  protected readonly candidateTags = 5;
  protected readonly voiceErrorKey = voiceErrorKey;
  private readonly transloco = inject(TranslocoService);
  /**
   * Lo que se dijo de la copia y del juego, en una línea («PlayStation 5 · de 2023 ·
   * Precintado · Físico»), para que la persona vea qué se ha entendido.
   */
  protected readonly voiceDetails = computed(() => {
    const heard = this.store.voiceResult();
    if (!heard) return '';
    const t = (key: string, params?: Record<string, unknown>) =>
      this.transloco.translate(key, params);
    const options = 'collectionTypes.videogames.options';
    const parts = [
      heard.platformId ? (this.platformNamesById().get(heard.platformId) ?? '') : '',
      heard.releaseYear ? t('items.search.voice.year', { year: heard.releaseYear }) : '',
      heard.copy.edition ? t('items.search.voice.edition', { edition: heard.copy.edition }) : '',
      heard.copy.completeness ? t(`${options}.completeness.${heard.copy.completeness}`) : '',
      heard.copy.format ? t(`${options}.format.${heard.copy.format}`) : '',
    ];
    return parts.filter((part) => part !== '').join(' · ');
  });
  /** Otros textos leídos en la portada que aún no se han probado. */
  protected readonly otherCoverTitles = computed(() =>
    this.store.cover() === 'done'
      ? this.store.coverTitles().filter((title) => title !== this.text())
      : [],
  );

  private readonly platformNamesById = computed(
    () => new Map(this.platforms().map((platform) => [platform.id, platform.name])),
  );
  private readonly typed = new Subject<string>();
  private readonly barcodes = inject(BarcodesApi);
  private readonly metadata = inject(MetadataApi);

  protected readonly scanOpen = signal(false);
  protected readonly scanMessageKey = signal<string | null>(null);
  protected readonly scanSeverity = signal<'info' | 'warn'>('info');
  /** Código leído que aún no conocemos: si la persona elige un juego, lo recordamos. */
  private scanned: string | null = null;
  /** Foto de la portada identificada: viaja con el juego elegido por si se guarda. */
  private coverPhoto: Blob | null = null;
  /** Lo dicho de la copia al dictar el juego: viaja con el juego elegido para precargarlo. */
  private voiceCopy: VoiceCopyHints | null = null;

  constructor() {
    this.typed
      .pipe(debounceTime(SEARCH_DEBOUNCE_MS), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((text) => void this.store.search(text, this.platformId()));
  }

  protected changeText(text: string): void {
    // Otro texto es otra búsqueda: las etiquetas elegidas eran de la anterior.
    if (text.trim() !== this.text().trim()) this.store.clearTags();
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
    if (!details) return;
    this.picked.emit({
      details,
      platformId: this.platformId(),
      photo: this.coverPhoto,
      copy: this.voiceCopy,
    });
    await this.rememberScanned(details, this.platformId());
  }

  /**
   * Foto de la portada ya reducida: el servidor lee el texto y propone juegos (ADR 065). El
   * texto leído y la plataforma quedan en el buscador para afinar a mano.
   */
  protected async onCoverPhoto(photo: Blob): Promise<void> {
    this.coverPhoto = photo;
    this.voiceCopy = null;
    const result = await this.store.identifyCover(photo);
    if (!result) return;
    if (result.query) this.text.set(result.query);
    if (result.platformId) this.platformId.set(result.platformId);
  }

  /**
   * Lo dictado: el servidor lo transcribe, entiende título y detalles y propone juegos,
   * primero los que encajan con lo dicho (ADR 072). El título y la plataforma quedan en el
   * buscador para afinar a mano; los datos de la copia, para precargar el alta.
   */
  protected async onVoice(audio: Blob): Promise<void> {
    this.coverPhoto = null;
    const result = await this.store.identifyVoice(audio);
    if (!result) return;
    this.voiceCopy = result.copy;
    if (result.query) this.text.set(result.query);
    if (result.platformId) this.platformId.set(result.platformId);
  }

  /** Lo que ya tenemos en el catálogo no es lo buscado: pregunta directamente al proveedor. */
  protected searchOutside(): void {
    void this.store.search(this.text(), this.platformId(), true);
  }

  protected isChosen(tag: string): boolean {
    const key = tag.toLowerCase();
    return this.store.tags().some((chosen) => chosen.toLowerCase() === key);
  }

  /** Elige o quita una etiqueta y repite la búsqueda con ella (ADR 073). */
  protected toggleTag(tag: string): void {
    if (this.store.toggleTag(tag)) this.repeatSearch();
  }

  protected clearTags(): void {
    this.store.clearTags();
    this.repeatSearch();
  }

  private repeatSearch(): void {
    void this.store.search(this.text(), this.platformId(), this.store.skipCatalog());
  }

  /** Prueba otro de los textos leídos en la portada. */
  protected searchCoverTitle(title: string): void {
    this.store.clearTags();
    this.text.set(title);
    void this.store.search(title, this.platformId());
  }

  /** Un código leído con la cámara (o escrito): lo busca en el índice propio. */
  protected async onCode(code: string): Promise<void> {
    this.scanned = null;
    this.scanSeverity.set('info');
    this.scanMessageKey.set('items.search.scan.looking');
    try {
      const mapping = await firstValueFrom(this.barcodes.find(code));
      const details = await firstValueFrom(
        this.metadata.details(mapping.provider, mapping.externalId),
      );
      this.scanOpen.set(false);
      this.scanMessageKey.set('items.search.scan.identified');
      this.picked.emit({
        details,
        platformId: mapping.platformId ?? this.platformId(),
        photo: null,
        copy: null,
      });
    } catch (error) {
      const status = toApiError(error).status;
      this.scanSeverity.set('warn');
      if (status === 404) {
        this.scanned = code;
        this.scanMessageKey.set('items.search.scan.unknown');
      } else if (status === 400) {
        this.scanMessageKey.set('items.search.scan.invalid');
      } else {
        this.scanMessageKey.set('items.search.scan.failed');
      }
    }
  }

  /** Si veníamos de un código desconocido, la ficha elegida lo identifica para la próxima vez. */
  private async rememberScanned(details: GameDetails, platformId: string | null): Promise<void> {
    const code = this.scanned;
    if (!code) return;
    this.scanned = null;
    this.scanMessageKey.set(null);
    try {
      await firstValueFrom(
        this.barcodes.confirm(code, {
          provider: details.provider,
          externalId: details.externalId,
          title: details.title,
          ...(platformId ? { platformId } : {}),
        }),
      );
    } catch {
      // Es un extra: si no se puede recordar, el alta sigue como siempre.
    }
  }
}
