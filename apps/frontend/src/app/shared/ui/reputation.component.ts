import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TagModule } from 'primeng/tag';

export type ReputationLevel = 'newcomer' | 'reliable' | 'trusted' | 'exemplary';

export interface ReputationData {
  readonly level: ReputationLevel;
  readonly completedTrades: number;
  readonly reviewCount: number;
  readonly averageRating: number | null;
}

const SEVERITY = {
  newcomer: 'secondary',
  reliable: 'info',
  trusted: 'success',
  exemplary: 'contrast',
} as const;

/**
 * Cómo intercambia una persona: su nivel y el desglose del que sale (ADR 058). Nunca una
 * puntuación numérica.
 */
@Component({
  selector: 'app-reputation',
  imports: [TagModule, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="reputation">
      <p-tag
        class="reputation__level"
        [severity]="severity()"
        [value]="'trading.reputation.level.' + reputation().level | transloco"
      />
      <span class="reputation__trades">{{
        'trading.reputation.trades' | transloco: { count: reputation().completedTrades }
      }}</span>
      @if (reputation().averageRating !== null) {
        <span class="reputation__rating">{{
          'trading.reputation.rating'
            | transloco: { average: reputation().averageRating, count: reputation().reviewCount }
        }}</span>
      } @else {
        <span class="reputation__rating">{{ 'trading.reputation.noReviews' | transloco }}</span>
      }
    </p>
  `,
  styles: `
    .reputation {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.25rem 1rem;
      margin: 0;
    }
  `,
})
export class ReputationComponent {
  readonly reputation = input.required<ReputationData>();
  protected readonly severity = computed(() => SEVERITY[this.reputation().level]);
}
