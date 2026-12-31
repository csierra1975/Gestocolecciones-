import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { WorkDefinition } from '@gestocolecciones/contracts';
import { ButtonModule } from 'primeng/button';

/** Lo que se enseña de un candidato, sea del tipo que sea. */
export interface CandidateView {
  readonly externalId: string;
  readonly title: string;
  /** Datos que lo distinguen de otro con el mismo título: año, plataformas, subtítulo... */
  readonly meta: readonly string[];
  readonly tags?: readonly string[];
  readonly coverUrl: string | null;
  readonly sourceUrl: string;
}

/**
 * Resultados de un buscador del alta asistida: portada, título, lo que distingue a cada obra y
 * el enlace al proveedor, que se cita siempre (ADR 028). Lo comparten todos los tipos.
 */
@Component({
  selector: 'app-work-candidates',
  imports: [TranslocoPipe, ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="candidates">
      @for (work of candidates(); track work.externalId) {
        <li class="candidate">
          @if (work.coverUrl) {
            <img
              class="candidate__cover"
              [style.aspect-ratio]="cover().ratio"
              [style.object-fit]="cover().crop ? 'cover' : 'contain'"
              [src]="work.coverUrl"
              alt=""
              loading="lazy"
              width="56"
            />
          } @else {
            <span
              class="candidate__cover"
              [style.aspect-ratio]="cover().ratio"
              aria-hidden="true"
            ></span>
          }
          <div class="candidate__body">
            <span class="candidate__title">{{ work.title }}</span>
            <span class="candidate__meta">
              @for (text of work.meta; track $index) {
                <span>{{ text }}</span>
              }
            </span>
            @if (work.tags?.length) {
              <span class="candidate__tags">
                <span class="visually-hidden">{{ 'items.search.tags.label' | transloco }}:</span>
                {{ work.tags?.join(' · ') }}
              </span>
            }
            <a
              class="candidate__source"
              [href]="work.sourceUrl"
              target="_blank"
              rel="noopener noreferrer"
            >
              {{ 'items.search.viewAt' | transloco: { provider: provider() } }}
            </a>
          </div>
          <p-button
            icon="pi pi-check"
            [label]="useKey() | transloco"
            [ariaLabel]="(useKey() | transloco) + ': ' + work.title"
            [loading]="picking() === work.externalId"
            [disabled]="picking() !== null"
            (onClick)="use.emit(work.externalId)"
          />
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
    }
    .candidates {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .candidate {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      gap: 1rem;
      padding: 0.75rem;
      border: var(--gc-outline);
      border-radius: var(--p-content-border-radius);
      background: var(--gc-paper);
    }
    .candidate__cover {
      display: block;
      width: 3.5rem;
      border: var(--gc-outline);
      border-radius: var(--p-border-radius-sm);
      background: var(--gc-grape-tint);
    }
    .candidate__body {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      min-width: 0;
    }
    .candidate__title {
      font-family: var(--gc-font-display);
      font-size: 1.125rem;
      font-weight: 800;
      overflow-wrap: break-word;
    }
    .candidate__meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      color: var(--p-text-muted-color);
    }
    .candidate__tags {
      font-size: 0.875rem;
      color: var(--p-text-muted-color);
      overflow-wrap: anywhere;
    }
    .candidate__source {
      align-self: flex-start;
      font-size: 0.875rem;
    }
    @media (max-width: 599px) {
      .candidate {
        grid-template-columns: auto minmax(0, 1fr);
      }
      .candidate p-button {
        grid-column: 1 / -1;
      }
    }
  `,
})
export class WorkCandidatesComponent {
  readonly candidates = input.required<readonly CandidateView[]>();
  /** Nombre del proveedor que se cita. */
  readonly provider = input.required<string>();
  /** Clave del botón: «Usar este juego», «Usar esta película»... */
  readonly useKey = input.required<string>();
  /** Id del candidato cuya ficha se está trayendo. */
  readonly picking = input<string | null>(null);
  readonly cover = input<WorkDefinition['cover']>({ ratio: '3 / 4', crop: true });
  /** Id (`externalId`) del candidato elegido. */
  readonly use = output<string>();
}
