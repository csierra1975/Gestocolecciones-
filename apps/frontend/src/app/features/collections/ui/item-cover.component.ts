import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import type { WorkDefinition } from '@gestocolecciones/contracts';
import { toneClass, toneFor } from '../../../shared/ui/tone';

export const DEFAULT_COVER: WorkDefinition['cover'] = { ratio: '3 / 4', crop: true };

/**
 * Portada de un ítem en la proporción que diga su tipo (3:4 en las cajas de juego). Si no tiene o la CDN del proveedor
 * falla, una cubierta de color con el título. Es decorativa: el título va siempre en el enlace.
 */
@Component({
  selector: 'app-item-cover',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[style.aspect-ratio]': 'cover().ratio' },
  template: `
    @if (shownUrl(); as url) {
      <img
        [src]="url"
        [style.object-fit]="cover().crop ? 'cover' : 'contain'"
        alt=""
        loading="lazy"
        (error)="failed.set(true)"
      />
    } @else {
      <span [class]="'blank ' + tone()"
        ><span class="blank__title">{{ title() }}</span></span
      >
    }
  `,
  styles: `
    :host {
      display: block;
      overflow: hidden;
      background: var(--gc-ink-soft);
    }
    img {
      display: block;
      width: 100%;
      height: 100%;
    }
    .blank {
      display: flex;
      align-items: flex-end;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      padding: 0.75rem;
      background:
        var(--brush-figure) right -18% top 6% / 90% auto no-repeat,
        var(--brush-sweep) left -30% bottom 26% / 170% 30% no-repeat,
        var(--tone);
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
  /** Las cartas no se recortan: lo piden las condiciones de Scryfall. */
  readonly cover = input<WorkDefinition['cover']>(DEFAULT_COVER);

  protected readonly failed = linkedSignal({ source: this.url, computation: () => false });
  protected readonly shownUrl = computed(() => (this.failed() ? null : this.url()));
  protected readonly tone = computed(() => toneClass(toneFor(this.itemId())));
}
