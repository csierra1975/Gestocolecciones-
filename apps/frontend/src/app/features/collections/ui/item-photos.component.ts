import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { MAX_PHOTOS_PER_ITEM, PHOTO_ACCEPTED_TYPES } from '@gestocolecciones/contracts';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ImageModule } from 'primeng/image';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SkeletonModule } from 'primeng/skeleton';
import { ItemPhotosStore } from '../item-photos.store';

/**
 * Galería de fotos de un ítem: miniaturas que se amplían, subida de varias a la vez y borrado
 * con confirmación. Las URLs son firmadas y caducan: si una imagen deja de cargar, se renuevan.
 */
@Component({
  selector: 'app-item-photos',
  imports: [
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
        <input
          #picker
          class="visually-hidden"
          type="file"
          multiple
          [accept]="accept"
          tabindex="-1"
          aria-hidden="true"
          (change)="pick($event)"
        />
        <p-button
          icon="pi pi-camera"
          [label]="'photos.add' | transloco"
          [outlined]="true"
          [disabled]="store.full()"
          [loading]="store.uploading() > 0"
          (onClick)="picker.click()"
        />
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
                    imageClass="photo__img"
                    (onImageError)="store.refreshUrls()"
                  />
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
    .photo :deep(.photo__img) {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .photo :deep(.p-image) {
      display: block;
      width: 100%;
      height: 100%;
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
      rejectButtonProps: { text: true },
      accept: () => {
        void this.store.remove(photoId);
      },
    });
  }
}
