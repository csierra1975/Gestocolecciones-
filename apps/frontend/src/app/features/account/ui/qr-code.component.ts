import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { encode } from 'uqr';

/**
 * Código QR dibujado como SVG a partir de la matriz de módulos (sin `innerHTML`). Siempre
 * oscuro sobre claro, también en modo oscuro, porque así lo leen todas las cámaras.
 */
@Component({
  selector: 'app-qr-code',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      class="qr"
      role="img"
      [attr.aria-label]="label()"
      [attr.viewBox]="'0 0 ' + matrix().size + ' ' + matrix().size"
      shape-rendering="crispEdges"
    >
      <rect class="qr-background" [attr.width]="matrix().size" [attr.height]="matrix().size" />
      <path class="qr-modules" [attr.d]="path()" />
    </svg>
  `,
  styles: `
    :host {
      display: block;
      width: min(100%, 14rem);
    }
    .qr {
      display: block;
      width: 100%;
      height: auto;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
    }
    .qr-background {
      fill: var(--p-surface-0);
    }
    .qr-modules {
      fill: var(--gc-on-color);
    }
  `,
})
export class QrCodeComponent {
  readonly value = input.required<string>();
  readonly label = input.required<string>();

  protected readonly matrix = computed(() => encode(this.value(), { ecc: 'M', border: 2 }));

  /** Un subcamino por módulo oscuro: un solo nodo del DOM aunque el QR sea grande. */
  protected readonly path = computed(() => {
    const parts: string[] = [];
    this.matrix().data.forEach((row, y) => {
      row.forEach((dark, x) => {
        if (dark) {
          parts.push(`M${x} ${y}h1v1h-1z`);
        }
      });
    });
    return parts.join('');
  });
}
