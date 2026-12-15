import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

export interface ReputationData {
  readonly completedTrades: number;
  readonly reviewCount: number;
  readonly averageRating: number | null;
}

/** Cómo intercambia una persona: intercambios completados y media de valoraciones. */
@Component({
  selector: 'app-reputation',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="reputation">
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
      gap: 0.25rem 1rem;
      margin: 0;
    }
  `,
})
export class ReputationComponent {
  readonly reputation = input.required<ReputationData>();
}
