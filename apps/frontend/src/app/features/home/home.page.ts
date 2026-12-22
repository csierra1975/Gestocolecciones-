import { ChangeDetectionStrategy, Component, inject, type OnInit } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { HealthStore } from '../../data-access/health/health.store';
import { StatusBadgeComponent } from '../../shared/ui/status-badge.component';

/** Componente contenedor: orquesta el store y delega el pintado en componentes de presentación. */
@Component({
  selector: 'app-home-page',
  imports: [ButtonModule, CardModule, StatusBadgeComponent, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-card [header]="'home.title' | transloco">
      <p>{{ 'home.intro' | transloco }}</p>
      <p class="backend-status">
        <span>{{ 'home.backend' | transloco }}</span>
        <app-status-badge [status]="health.status()" />
        @if (health.version(); as version) {
          <small>v{{ version }}</small>
        }
      </p>
      <p-button
        styleClass="gc-has-icon"
        [label]="'home.retry' | transloco"
        icon="pi pi-refresh"
        [loading]="health.status() === 'loading'"
        (onClick)="health.check()"
      />
    </p-card>
  `,
  styles: `
    .backend-status {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
  `,
})
export class HomePage implements OnInit {
  protected readonly health = inject(HealthStore);

  ngOnInit(): void {
    void this.health.check();
  }
}
