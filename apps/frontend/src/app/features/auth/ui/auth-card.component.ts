import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CardModule } from 'primeng/card';

/** Marco común de las pantallas de autenticación: tarjeta centrada con título. */
@Component({
  selector: 'app-auth-card',
  imports: [CardModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="auth-card" [attr.aria-labelledby]="headingId">
      <p-card>
        <h1 class="auth-card__title" [id]="headingId">{{ heading() }}</h1>
        <ng-content />
      </p-card>
    </section>
  `,
  styles: `
    .auth-card {
      width: 100%;
      max-width: 28rem;
      margin: 2rem auto;
    }
    .auth-card__title {
      margin: 0 0 1.5rem;
      font-size: 1.5rem;
      font-weight: 500;
    }
  `,
})
export class AuthCardComponent {
  readonly heading = input.required<string>();
  protected readonly headingId = 'auth-card-heading';
}
