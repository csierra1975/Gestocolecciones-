import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';

/**
 * Comparte una colección o un ítem públicos (ADR 061). Comparte el enlace `/s/…`, que lleva
 * la vista previa para redes y redirige a la vista pública. Usa la hoja de compartir del
 * sistema (Web Share API) y, si no hay, copia el enlace.
 */
@Component({
  selector: 'app-share-button',
  imports: [TranslocoPipe, ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-button
      icon="pi pi-share-alt"
      [outlined]="true"
      [label]="'share.button' | transloco"
      (onClick)="share()"
    />
    <span class="share-status" role="status">
      @if (statusKey(); as key) {
        {{ key | transloco }}
      }
    </span>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .share-status {
      font-weight: 700;
    }
  `,
})
export class ShareButtonComponent {
  /** Ruta compartida sin el prefijo `/s`, p. ej. `/c/<id>` o `/c/<id>/i/<itemId>`. */
  readonly path = input.required<string>();
  readonly title = input.required<string>();

  private readonly document = inject(DOCUMENT);
  private readonly transloco = inject(TranslocoService);
  protected readonly statusKey = signal<string | null>(null);

  protected async share(): Promise<void> {
    this.statusKey.set(null);
    const lang = this.transloco.getActiveLang();
    const url = `${this.document.location.origin}/s${this.path()}?lang=${encodeURIComponent(lang)}`;
    const nav = this.document.defaultView?.navigator;
    if (nav && typeof nav.share === 'function') {
      try {
        await nav.share({ title: this.title(), url });
        return;
      } catch (error) {
        // Cerrar la hoja de compartir no es un error.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      if (!nav) throw new Error('sin navegador');
      await nav.clipboard.writeText(url);
      this.statusKey.set('share.copied');
    } catch {
      this.statusKey.set('share.failed');
    }
  }
}
