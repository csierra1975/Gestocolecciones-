import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { GuideDialogComponent } from '../../shared/ui/guide/guide-dialog.component';
import { GUIDE_GROUPS, GUIDES } from '../../shared/ui/guide/guides';

/** Todo lo que se puede hacer en la web, agrupado; cada tarjeta abre su dibujo. */
@Component({
  selector: 'app-guide-page',
  imports: [TranslocoPipe, GuideDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header>
        <h1 class="page-title">{{ 'guide.title' | transloco }}</h1>
        <p class="page-intro">{{ 'guide.intro' | transloco }}</p>
      </header>
      @for (group of groups; track group.id) {
        <h2>{{ 'guide.groups.' + group.id | transloco }}</h2>
        <ul class="cards">
          @for (guide of group.guides; track guide.id) {
            <li>
              <button
                type="button"
                class="card"
                aria-haspopup="dialog"
                (click)="open.set(guide.id)"
              >
                <span class="icon gc-vivid" [style.background]="'var(--gc-' + guide.tone + ')'">
                  <i [class]="'pi pi-' + guide.icon" aria-hidden="true"></i>
                </span>
                <span>
                  <strong>{{ 'guide.flows.' + guide.id + '.title' | transloco }}</strong>
                  <small>{{ 'guide.flows.' + guide.id + '.card' | transloco }}</small>
                </span>
              </button>
            </li>
          }
        </ul>
      }
      <app-guide-dialog [(guideId)]="open" />
    </section>
  `,
  styles: `
    .page {
      max-width: var(--gc-page-wide);
      margin: 0 auto;
      padding: 0 1rem 2rem;
    }
    h2 {
      margin: 1.5rem 0 0.75rem;
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .cards li {
      display: flex;
    }
    .card {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      width: 100%;
      padding: 0.875rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
      color: var(--p-text-color);
      font: inherit;
      text-align: left;
      cursor: pointer;
      transition: translate 160ms var(--gc-ease-pop);
    }
    .card:hover {
      translate: 0 -3px;
    }
    @media (prefers-reduced-motion: reduce) {
      .card {
        transition: none;
      }
      .card:hover {
        translate: none;
      }
    }
    .icon {
      display: grid;
      place-items: center;
      flex: none;
      width: 3rem;
      height: 3rem;
      border: var(--gc-outline);
      border-radius: 50%;
      color: var(--gc-on-color);
    }
    .icon i {
      font-size: 1.3rem;
    }
    strong,
    small {
      display: block;
    }
    strong {
      font-family: var(--gc-font-display);
      font-size: 1.05rem;
    }
  `,
})
export class GuidePage {
  protected readonly open = signal<string | null>(null);
  protected readonly groups = GUIDE_GROUPS.map((id) => ({
    id,
    guides: GUIDES.filter((guide) => guide.group === id),
  }));
}
