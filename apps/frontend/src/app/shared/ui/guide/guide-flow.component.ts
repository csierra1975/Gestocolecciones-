import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Guide } from './guides';

/** Dibuja los pasos de una guía como pegatinas unidas por flechas. */
@Component({
  selector: 'app-guide-flow',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let prefix = 'guide.flows.' + guide().id;
    @for (block of numbered(); track $index; let first = $first) {
      @if (!first) {
        <span class="arrow arrow--down" aria-hidden="true"></span>
      }
      @if (block.choose) {
        <p class="choose">
          {{ block.number }}. {{ prefix + '.choose.' + block.choose | transloco }}
        </p>
      }
      <ol class="steps" [class.steps--options]="block.choose">
        @for (step of block.steps; track step.key; let last = $last) {
          <li class="step">
            @if (step.who) {
              <span class="who" [class]="'who who--' + step.who">{{
                'guide.who.' + step.who | transloco
              }}</span>
            }
            <span class="icon gc-vivid" [style.background]="'var(--gc-' + step.tone + ')'">
              <i [class]="'pi pi-' + step.icon" aria-hidden="true"></i>
            </span>
            <strong>
              @if (!block.choose) {
                {{ block.number + $index }}.
              }
              {{ prefix + '.steps.' + step.key + '.title' | transloco }}</strong
            >
            <span class="text">{{ prefix + '.steps.' + step.key + '.text' | transloco }}</span>
          </li>
          @if (!block.choose && !last) {
            <li class="arrow" aria-hidden="true" role="presentation"></li>
          }
        }
      </ol>
    }
  `,
  styleUrl: './guide-flow.component.scss',
})
export class GuideFlowComponent {
  readonly guide = input.required<Guide>();

  /** Cada paso en orden tiene su número; un grupo de alternativas ocupa uno solo. */
  protected readonly numbered = computed(() => {
    let next = 1;
    return this.guide().blocks.map((block) => {
      const number = next;
      next += block.choose ? 1 : block.steps.length;
      return { ...block, number };
    });
  });
}
