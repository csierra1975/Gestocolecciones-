import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { parseLimitedMarkdown } from '../../../shared/format/limited-markdown';

/** Cuerpo de un comentario: Markdown limitado montado con plantillas, nunca como HTML. */
@Component({
  selector: 'app-comment-body',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (paragraph of paragraphs(); track $index) {
      <p>
        @for (line of paragraph; track $index) {
          @if ($index > 0) {
            <br />
          }
          @for (part of line; track $index) {
            @switch (part.type) {
              @case ('bold') {
                <strong>{{ part.text }}</strong>
              }
              @case ('italic') {
                <em>{{ part.text }}</em>
              }
              @case ('code') {
                <code>{{ part.text }}</code>
              }
              @case ('link') {
                <a [href]="part.url" target="_blank" rel="noopener noreferrer nofollow ugc">{{
                  part.text
                }}</a>
              }
              @default {
                {{ part.text }}
              }
            }
          }
        }
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
      overflow-wrap: anywhere;
    }
    p {
      margin: 0 0 0.5rem;
    }
    p:last-child {
      margin-bottom: 0;
    }
    code {
      padding: 0.0625rem 0.375rem;
      border-radius: 6px;
      background: var(--p-content-hover-background);
      font-size: 0.9em;
    }
  `,
})
export class CommentBodyComponent {
  readonly body = input.required<string>();
  protected readonly paragraphs = computed(() => parseLimitedMarkdown(this.body()));
}
