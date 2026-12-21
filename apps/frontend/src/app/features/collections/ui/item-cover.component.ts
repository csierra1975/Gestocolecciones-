import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { toneClass, toneFor } from '../../../shared/ui/tone';

/**
 * Portada de un ítem en la proporción de una caja (3:4). Si no tiene o la CDN del proveedor
 * falla, una cubierta de color con el título. Es decorativa: el título va siempre en el enlace.
 */
@Component({
  selector: 'app-item-cover',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    @if (shownUrl(); as url) {
      <img [src]="url" alt="" loading="lazy" width="264" height="352" (error)="failed.set(true)" />
    } @else {
      <span [class]="'blank ' + tone()"
        ><span class="blank__title">{{ title() }}</span></span
      >
    }
  `,
  styles: `
    :host {
      display: block;
      aspect-ratio: 3 / 4;
      overflow: hidden;
      background: var(--gc-ink-soft);
    }
    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .blank {
      display: flex;
      align-items: flex-end;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      padding: 0.75rem;
      background: var(--tone);
      color: var(--gc-on-color);
    }
    .blank__title {
      display: -webkit-box;
      -webkit-line-clamp: 5;
      -webkit-box-orient: vertical;
      overflow: hidden;
      font-family: var(--gc-font-display);
      font-size: 1.125rem;
      font-weight: 800;
      line-height: 1.15;
      overflow-wrap: anywhere;
    }
  `,
})
export class ItemCoverComponent {
  readonly itemId = input.required<string>();
  readonly title = input.required<string>();
  readonly url = input.required<string | null>();

  protected readonly failed = linkedSignal({ source: this.url, computation: () => false });
  protected readonly shownUrl = computed(() => (this.failed() ? null : this.url()));
  protected readonly tone = computed(() => toneClass(toneFor(this.itemId())));
}
