import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAX_PHOTOS_PER_ITEM, PHOTO_ACCEPTED_TYPES } from '@gestocolecciones/contracts';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ImageModule } from 'primeng/image';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SkeletonModule } from 'primeng/skeleton';
import type { Photo } from '../../../data-access/media/photos-api.service';
import { ItemPhotosStore } from '../item-photos.store';

/** Una opción de componente o defecto de la clase del ítem. */
export interface TagOption {
  readonly value: string;
  readonly labelKey: string;
}

/**
 * Galería de fotos de un ítem: miniaturas que se amplían, fotos nuevas con la cámara o de la
 * galería del dispositivo (varias a la vez) y borrado con confirmación. Las URLs son firmadas y caducan: si una imagen deja de cargar, se renuevan.
 */
@Component({
  selector: 'app-item-photos',
  imports: [
    FormsModule,
    TranslocoPipe,
    ButtonModule,
    ImageModule,
    MessageModule,
    ProgressSpinnerModule,
    SkeletonModule,
  ],
  providers: [ItemPhotosStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="photos panel gc-rise" [attr.aria-labelledby]="'photos-title'">
      <header class="photos__header">
        <h2 class="photos__title" id="photos-title">
          {{ 'photos.title' | transloco }}
          <span class="photos__count">{{ store.photos().length }} / {{ max }}</span>
        </h2>
        <!-- Dos selectores: sin capture, Android puede no ofrecer la cámara. -->
        <input
          #camera
          class="visually-hidden"
          type="file"
          accept="image/*"
          capture="environment"
          tabindex="-1"
          aria-hidden="true"
          (change)="pick($event)"
        />
        <input
          #gallery
          class="visually-hidden"
          type="file"
          multiple
          [accept]="accept"
          tabindex="-1"
          aria-hidden="true"
          (change)="pick($event)"
        />
        <div class="photos__actions">
          <p-button
            class="photos__camera"
            icon="pi pi-camera"
            [label]="'photos.take' | transloco"
            [outlined]="true"
            [disabled]="store.full() || store.uploading() > 0"
            (onClick)="camera.click()"
          />
          <p-button
            icon="pi pi-images"
            [label]="'photos.gallery' | transloco"
            [outlined]="true"
            [disabled]="store.full() || store.uploading() > 0"
            (onClick)="gallery.click()"
          />
        </div>
      </header>

      <div aria-live="polite">
        @if (store.errorKey(); as key) {
          <p-message severity="error">{{ key | transloco: { max } }}</p-message>
        }
        @if (store.uploading() > 0) {
          <p class="visually-hidden">{{ 'photos.uploading' | transloco }}</p>
        }
      </div>

      @switch (store.status()) {
        @case ('loading') {
          <div class="photos__grid" role="status" [attr.aria-label]="'common.loading' | transloco">
            <p-skeleton height="8rem" />
            <p-skeleton height="8rem" />
          </div>
        }
        @case ('error') {
          <p class="photos__empty">{{ 'photos.loadError' | transloco }}</p>
        }
        @default {
          @if (store.photos().length === 0 && store.uploading() === 0) {
            <p class="photos__empty">{{ 'photos.empty' | transloco }}</p>
          } @else {
            <ul class="photos__grid">
              @for (photo of store.photos(); track photo.id; let i = $index) {
                <li class="photo">
                  <p-image
                    [src]="photo.url"
                    [alt]="'photos.alt' | transloco: { n: i + 1, title: itemTitle() }"
                    [preview]="true"
                    appendTo="body"
                    imageClass="photo__img"
                    (onImageError)="store.refreshUrls()"
                  />
                  @if (photo.component || photo.defects.length > 0) {
                    <p class="photo__caption">
                      @if (photo.component) {
                        <strong>{{ labelOf(photo.component) | transloco }}</strong>
                      }
                      @for (defect of photo.defects; track defect) {
                        <span class="photo__defect">{{ labelOf(defect) | transloco }}</span>
                      }
                    </p>
                  }
                  @if (hasOptions()) {
                    <p-button
                      class="photo__tag"
                      icon="pi pi-tag"
                      [rounded]="true"
                      severity="secondary"
                      size="small"
                      [ariaLabel]="'photos.tag.open' | transloco: { n: i + 1 }"
                      (onClick)="startTagging(photo)"
                    />
                  }
                  <p-button
                    class="photo__remove"
                    icon="pi pi-trash"
                    [rounded]="true"
                    severity="danger"
                    size="small"
                    [ariaLabel]="'photos.remove' | transloco: { n: i + 1 }"
                    (onClick)="confirmRemove(photo.id)"
                  />
                </li>
              }
              @if (tagging(); as editing) {
                <li class="tagger" role="group" [attr.aria-label]="'photos.tag.title' | transloco">
                  <label for="photo-component">{{ 'photos.tag.component' | transloco }}</label>
                  <select
                    id="photo-component"
                    [ngModel]="editing.component"
                    (ngModelChange)="setComponent($event)"
                  >
                    <option [ngValue]="null">{{ 'photos.tag.general' | transloco }}</option>
                    @for (option of components(); track option.value) {
                      <option [ngValue]="option.value">{{ option.labelKey | transloco }}</option>
                    }
                  </select>
                  <fieldset>
                    <legend>{{ 'photos.tag.defects' | transloco }}</legend>
                    @for (option of defects(); track option.value) {
                      <label class="tagger__defect">
                        <input
                          type="checkbox"
                          [checked]="editing.defects.includes(option.value)"
                          (change)="toggleDefect(option.value)"
                        />
                        {{ option.labelKey | transloco }}
                      </label>
                    }
                  </fieldset>
                  <div class="tagger__actions">
                    <p-button
                      icon="pi pi-check"
                      [label]="'photos.tag.save' | transloco"
                      [loading]="savingTag()"
                      (onClick)="saveTagging()"
                    />
                    <p-button
                      icon="pi pi-times"
                      [label]="'common.cancel' | transloco"
                      [outlined]="true"
                      (onClick)="tagging.set(null)"
                    />
                  </div>
                </li>
              }
              @for (pending of uploadingSlots(); track $index) {
                <li class="photo photo--pending">
                  <p-progress-spinner strokeWidth="4" [style]="{ width: '2rem', height: '2rem' }" />
                </li>
              }
            </ul>
          }
        }
      }
      <p class="photos__hint">{{ 'photos.hint' | transloco: { max } }}</p>
    </section>
  `,
  styles: `
    .photos {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .photos__header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }
    .photos__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    /* Sin pantalla táctil no hay cámara que abrir: el botón solo repetiría el selector. */
    @media not (any-pointer: coarse) {
      .photos__camera {
        display: none;
      }
    }
    .photos__title {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
      margin: 0;
    }
    .photos__count,
    .photos__empty,
    .photos__hint {
      margin: 0;
      color: var(--p-text-muted-color);
      font-size: 0.9rem;
      font-weight: 400;
    }
    .photos__grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 8.5rem), 1fr));
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .photo {
      position: relative;
      aspect-ratio: 1;
      overflow: hidden;
      border-radius: var(--gc-radius-panel);
      background: var(--gc-mint-tint);
      transition: transform 160ms ease-out;
    }
    .photo:hover,
    .photo:focus-within {
      transform: translateY(-2px);
    }
    .photo--pending {
      display: grid;
      place-items: center;
    }
    .photo ::ng-deep .photo__img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .photo ::ng-deep .p-image {
      display: block;
      width: 100%;
      height: 100%;
    }
    .photo__caption {
      position: absolute;
      inset: auto 0 0 0;
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
      margin: 0;
      padding: 0.25rem 0.375rem;
      background: color-mix(in srgb, var(--gc-card) 88%, transparent);
      font-size: 0.8rem;
      pointer-events: none;
    }
    .photo__defect::before {
      content: '⚠ ';
    }
    .photo__tag {
      position: absolute;
      top: 0.375rem;
      left: 0.375rem;
    }
    .tagger {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      grid-column: 1 / -1;
      padding: 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
    }
    .tagger select {
      min-height: 44px;
    }
    .tagger fieldset {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      margin: 0;
    }
    .tagger__defect {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
    }
    .tagger__actions {
      display: flex;
      gap: 0.5rem;
    }
    .photo__remove {
      position: absolute;
      top: 0.375rem;
      right: 0.375rem;
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    @media (prefers-reduced-motion: reduce) {
      .photo {
        transition: none;
      }
    }
  `,
})
export class ItemPhotosComponent {
  readonly collectionId = input.required<string>();
  readonly itemId = input.required<string>();
  /** Título del ítem, para el texto alternativo de cada foto. */
  readonly itemTitle = input.required<string>();
  /** Componentes y defectos de la clase del ítem, para marcarlos en las fotos. */
  readonly components = input<readonly TagOption[]>([]);
  readonly defects = input<readonly TagOption[]>([]);

  protected readonly store = inject(ItemPhotosStore);
  private readonly confirmation = inject(ConfirmationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly max = MAX_PHOTOS_PER_ITEM;
  protected readonly accept = PHOTO_ACCEPTED_TYPES.join(',');

  constructor() {
    effect(() => {
      const collectionId = this.collectionId();
      const itemId = this.itemId();
      untracked(() => void this.store.load(collectionId, itemId));
    });
  }

  protected readonly tagging = signal<{
    photoId: string;
    component: string | null;
    defects: string[];
  } | null>(null);
  protected readonly savingTag = signal(false);

  protected hasOptions(): boolean {
    return this.components().length > 0 || this.defects().length > 0;
  }

  protected labelOf(value: string): string {
    return (
      [...this.components(), ...this.defects()].find((o) => o.value === value)?.labelKey ?? value
    );
  }

  protected startTagging(photo: Photo): void {
    this.tagging.set({
      photoId: photo.id,
      component: photo.component,
      defects: [...photo.defects],
    });
  }

  protected setComponent(component: string | null): void {
    this.tagging.update((t) => (t ? { ...t, component } : t));
  }

  protected toggleDefect(defect: string): void {
    this.tagging.update((t) =>
      t
        ? {
            ...t,
            defects: t.defects.includes(defect)
              ? t.defects.filter((d) => d !== defect)
              : [...t.defects, defect],
          }
        : t,
    );
  }

  protected async saveTagging(): Promise<void> {
    const editing = this.tagging();
    if (!editing) return;
    this.savingTag.set(true);
    const saved = await this.store.tag(editing.photoId, editing.component, editing.defects);
    this.savingTag.set(false);
    if (saved) this.tagging.set(null);
  }

  protected uploadingSlots(): number[] {
    return Array.from({ length: this.store.uploading() }, (_, i) => i);
  }

  protected pick(event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.files) return;
    const files = [...input.files];
    // Para poder elegir otra vez el mismo fichero.
    input.value = '';
    void this.store.upload(files);
  }

  protected confirmRemove(photoId: string): void {
    this.confirmation.confirm({
      header: this.transloco.translate('photos.deleteTitle'),
      message: this.transloco.translate('photos.deleteMessage'),
      acceptLabel: this.transloco.translate('common.delete'),
      rejectLabel: this.transloco.translate('common.cancel'),
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { outlined: true },
      accept: () => {
        void this.store.remove(photoId);
      },
    });
  }
}
