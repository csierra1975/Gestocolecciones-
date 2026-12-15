import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { linkHost, linkify } from '../../shared/format/linkify';

/**
 * Texto de un mensaje privado: texto plano con los enlaces `http(s)` marcados como externos
 * y sin vista previa (ADR 042). Nunca se pinta HTML.
 */
@Component({
  selector: 'app-message-text',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (part of parts(); track $index) {
      @if (part.type === 'link') {
        <a class="external" [href]="part.url" target="_blank" rel="noopener noreferrer nofollow ugc"
          >{{ part.text }}<i class="pi pi-external-link" aria-hidden="true"></i
          ><span class="sr-only">
            ({{ 'messages.externalLink' | transloco: { host: host(part.url) } }})</span
          ></a
        >
      } @else {
        {{ part.text }}
      }
    }
  `,
  styles: `
    :host {
      display: block;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .external {
      text-decoration: underline;
    }
    .external .pi {
      margin-inline-start: 0.25rem;
      font-size: 0.75em;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class MessageTextComponent {
  readonly text = input.required<string>();
  protected readonly parts = computed(() => linkify(this.text()));
  protected readonly host = linkHost;
}
