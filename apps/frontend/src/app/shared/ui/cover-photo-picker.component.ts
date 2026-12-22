import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { reducePhoto } from './reduce-photo';

/**
 * Saca una foto de la portada con la cámara trasera o la elige de la galería, la reduce en el
 * dispositivo y la emite (ADR 065). Usa el selector de ficheros del sistema, así que funciona
 * en cualquier navegador móvil, también en los que no leen códigos de barras.
 */
@Component({
  selector: 'app-cover-photo-picker',
  imports: [TranslocoPipe, ButtonModule, MessageModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="cover-picker">
      <div class="cover-picker__actions">
        <p-button
          styleClass="gc-has-icon"
          type="button"
          icon="pi pi-camera"
          [outlined]="true"
          [label]="'coverPhoto.take' | transloco"
          [loading]="busy() || reducing()"
          [disabled]="busy() || reducing()"
          (onClick)="camera.click()"
        />
        <p-button
          type="button"
          icon="pi pi-image"
          [text]="true"
          [label]="'coverPhoto.gallery' | transloco"
          [disabled]="busy() || reducing()"
          (onClick)="gallery.click()"
        />
      </div>
      <input
        #camera
        class="cover-picker__file"
        type="file"
        accept="image/*"
        capture="environment"
        tabindex="-1"
        aria-hidden="true"
        (change)="onFile($event)"
      />
      <input
        #gallery
        class="cover-picker__file"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        tabindex="-1"
        aria-hidden="true"
        (change)="onFile($event)"
      />
      <p class="cover-picker__hint">{{ 'coverPhoto.hint' | transloco }}</p>
      @if (errorKey(); as key) {
        <p-message severity="warn" role="alert">{{ key | transloco }}</p-message>
      }
    </div>
  `,
  styles: `
    .cover-picker {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      align-items: flex-start;
    }
    .cover-picker__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .cover-picker__file {
      display: none;
    }
    .cover-picker__hint {
      margin: 0;
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
  `,
})
export class CoverPhotoPickerComponent {
  /** El contenedor está identificando la foto anterior. */
  readonly busy = input(false);
  /** La foto ya reducida, lista para enviar. */
  readonly photo = output<Blob>();

  protected readonly reducing = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  protected async onFile(event: Event): Promise<void> {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    // Se vacía para que elegir la misma foto otra vez vuelva a disparar el cambio.
    target.value = '';
    if (!file) return;
    this.errorKey.set(null);
    this.reducing.set(true);
    try {
      const reduced = await reducePhoto(file);
      if (reduced) this.photo.emit(reduced);
      else this.errorKey.set('coverPhoto.errors.unreadable');
    } finally {
      this.reducing.set(false);
    }
  }
}
