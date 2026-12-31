import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

export interface BadgeData {
  readonly code: string;
}

/** Insignias conseguidas como pegatinas con su nombre y qué las da (presentación). */
@Component({
  selector: 'app-achievement-badges',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="badges">
      @for (badge of badges(); track badge.code) {
        <li class="badge gc-card gc-hop">
          <span class="badge__name">{{
            'achievements.codes.' + badge.code + '.name' | transloco
          }}</span>
          <span class="badge__hint">{{
            'achievements.codes.' + badge.code + '.description' | transloco
          }}</span>
        </li>
      }
    </ul>
  `,
  styles: `
    .badges {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .badge {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      max-width: 14rem;
      padding: 0.625rem 0.875rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
    }
    .badge__name {
      font-weight: 800;
    }
    .badge__hint {
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
    }
  `,
})
export class AchievementBadgesComponent {
  readonly badges = input.required<readonly BadgeData[]>();
}
