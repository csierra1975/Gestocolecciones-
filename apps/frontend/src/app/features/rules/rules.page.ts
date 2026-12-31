import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

const RULES = ['respect', 'spam', 'legal', 'impersonation', 'privacy'] as const;

/** Normas de la comunidad (`/rules`): lo que se espera y cómo se actúa ante una denuncia. */
@Component({
  selector: 'app-rules-page',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="page">
      <h1 class="page-title">{{ 'rules.title' | transloco }}</h1>
      <p>{{ 'rules.intro' | transloco }}</p>
      <ol class="rules">
        @for (rule of rules; track rule) {
          <li>
            <strong>{{ 'rules.items.' + rule + '.title' | transloco }}</strong>
            {{ 'rules.items.' + rule + '.text' | transloco }}
          </li>
        }
      </ol>
      <h2>{{ 'rules.reportTitle' | transloco }}</h2>
      <p>{{ 'rules.reportText' | transloco }}</p>
      <h2>{{ 'rules.removalTitle' | transloco }}</h2>
      <p>{{ 'rules.removalText' | transloco }}</p>
    </article>
  `,
  styles: `
    .page {
      max-width: var(--gc-page-medium);
      margin-inline: auto;
      line-height: 1.6;
    }
    .page-title {
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .rules {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding-inline-start: 1.25rem;
    }
  `,
})
export class RulesPage {
  protected readonly rules = RULES;
}
