import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';

/**
 * Botón «Volver» de una pantalla: el mismo en todas, arriba a la izquierda y con flecha. Comparte
 * fila con «¿Cómo funciona?» (`.gc-back` en `styles.scss`).
 */
@Component({
  selector: 'app-back-link',
  imports: [RouterLink, ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'gc-back' },
  template: `
    <a pButton class="back" severity="contrast" [outlined]="true" [routerLink]="link()">
      <i class="pi pi-arrow-left" aria-hidden="true"></i>
      <span class="back__label">{{ label() }}</span>
    </a>
  `,
  styles: `
    :host {
      display: flex;
    }
    .back {
      max-width: 100%;
    }
    .back__label {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class BackLinkComponent {
  readonly link = input.required<string | readonly unknown[]>();
  readonly label = input.required<string>();
}
