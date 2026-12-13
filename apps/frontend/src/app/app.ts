import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SelectButtonModule } from 'primeng/selectbutton';
import { FormsModule } from '@angular/forms';
import { AVAILABLE_LANGS } from './core/i18n/i18n';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, TranslocoPipe, SelectButtonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="app-header">
      <h1>{{ 'app.name' | transloco }}</h1>
      <p-selectbutton
        [options]="langs"
        [ngModel]="transloco.getActiveLang()"
        (ngModelChange)="transloco.setActiveLang($event)"
        [allowEmpty]="false"
        [attr.aria-label]="'app.language' | transloco"
      />
    </header>
    <main class="app-main">
      <router-outlet />
    </main>
  `,
  styles: `
    .app-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 1rem 1.5rem;
    }
    .app-main {
      padding: 0 1.5rem 1.5rem;
    }
  `,
})
export class App {
  protected readonly transloco = inject(TranslocoService);
  protected readonly langs = [...AVAILABLE_LANGS];
}
