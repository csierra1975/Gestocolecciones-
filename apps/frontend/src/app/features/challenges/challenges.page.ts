import { ChangeDetectionStrategy, Component, inject, signal, type OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../../core/auth/session.store';
import {
  ChallengesApi,
  type ChallengeSummary,
} from '../../data-access/challenges/challenges-api.service';
import { PHASE_SEVERITY, phaseDate } from './challenge-dates';

/** Retos de la comunidad (`/challenges`): en qué fase está cada uno y hasta cuándo. */
@Component({
  selector: 'app-challenges-page',
  imports: [RouterLink, TranslocoPipe, ButtonModule, MessageModule, SkeletonModule, TagModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header>
        <h1 class="page-title">{{ 'challenges.title' | transloco }}</h1>
        <p class="page-intro">{{ 'challenges.intro' | transloco }}</p>
        @if (session.isAdmin()) {
          <a pButton routerLink="/challenges/new"
            ><i class="pi pi-plus" aria-hidden="true"></i>{{ 'challenges.create' | transloco }}</a
          >
        }
      </header>

      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">
          {{ key | transloco }}
          <p-button
            icon="pi pi-refresh"
            [outlined]="true"
            [label]="'challenges.retry' | transloco"
            (onClick)="load()"
          />
        </p-message>
      }

      @if (items(); as list) {
        @if (list.length === 0) {
          <p class="panel">{{ 'challenges.empty' | transloco }}</p>
        }
        <ul class="entries">
          @for (c of list; track c.id) {
            <li class="entry gc-card">
              <p class="entry__head">
                <a class="entry__title" [routerLink]="['/challenges', c.id]">{{ c.title }}</a>
                <p-tag
                  [severity]="severity[c.phase]"
                  [value]="'challenges.phase.' + c.phase | transloco"
                />
              </p>
              <p class="entry__hint">
                {{ 'challenges.until.' + c.phase | transloco: { date: day(phaseDate(c)) } }} ·
                {{ 'challenges.entryCount' | transloco: { count: c.entryCount } }}
              </p>
            </li>
          }
        </ul>
      } @else if (!errorKey()) {
        <p-skeleton height="8rem" />
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      max-width: var(--gc-page-medium);
      margin-inline: auto;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .page-intro {
      margin: 0 0 0.5rem;
      color: var(--p-text-muted-color);
    }
    .entries {
      display: flex;
      flex-direction: column;
      gap: 0.875rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .entry {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
    }
    .entry p {
      margin: 0;
    }
    .entry__head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .entry__title {
      font-weight: 800;
      font-size: 1.125rem;
    }
    .entry__hint {
      color: var(--p-text-muted-color);
    }
  `,
})
export class ChallengesPage implements OnInit {
  private readonly api = inject(ChallengesApi);
  private readonly transloco = inject(TranslocoService);
  protected readonly session = inject(SessionStore);

  protected readonly severity = PHASE_SEVERITY;
  protected readonly phaseDate = phaseDate;
  protected readonly items = signal<ChallengeSummary[] | null>(null);
  protected readonly errorKey = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected day(iso: string): string {
    return new Date(iso).toLocaleString(this.transloco.getActiveLang(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  }

  protected async load(): Promise<void> {
    this.items.set(null);
    this.errorKey.set(null);
    try {
      this.items.set(await firstValueFrom(this.api.list()));
    } catch {
      this.errorKey.set('challenges.errors.load_failed');
    }
  }
}
