import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { firstValueFrom } from 'rxjs';
import { featureErrorKey } from '../../core/http/feature-error-key';
import {
  CHALLENGE_ENTRY_KINDS,
  CHALLENGE_THEME_MAX_LENGTH,
  CHALLENGE_TITLE_MAX_LENGTH,
  ChallengesApi,
  type ChallengeEntryKind,
} from '../../data-access/challenges/challenges-api.service';

/** Crear un reto (`/challenges/new`, solo moderación): tema, qué se inscribe y fechas. */
@Component({
  selector: 'app-new-challenge-page',
  imports: [FormsModule, RouterLink, TranslocoPipe, ButtonModule, MessageModule, TextareaModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <h1 class="page-title">{{ 'challenges.new.title' | transloco }}</h1>
      <p class="page-intro">{{ 'challenges.new.intro' | transloco }}</p>
      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }
      <form class="form panel" (ngSubmit)="submit()">
        <label for="challenge-title">{{ 'challenges.new.name' | transloco }}</label>
        <input
          id="challenge-title"
          name="title"
          type="text"
          [maxlength]="titleMax"
          [ngModel]="name()"
          (ngModelChange)="name.set($event)"
        />

        <label for="challenge-theme">{{ 'challenges.new.theme' | transloco }}</label>
        <textarea
          pTextarea
          id="challenge-theme"
          name="theme"
          rows="4"
          [maxlength]="themeMax"
          [ngModel]="theme()"
          (ngModelChange)="theme.set($event)"
        ></textarea>

        <label for="challenge-kind">{{ 'challenges.new.entryKind' | transloco }}</label>
        <select
          id="challenge-kind"
          name="entryKind"
          [ngModel]="entryKind()"
          (ngModelChange)="entryKind.set($event)"
        >
          @for (k of kinds; track k) {
            <option [value]="k">{{ 'challenges.kind.' + k | transloco }}</option>
          }
        </select>

        <label for="challenge-entries">{{ 'challenges.new.entriesOpenAt' | transloco }}</label>
        <input
          id="challenge-entries"
          name="entriesOpenAt"
          type="datetime-local"
          [ngModel]="entriesOpenAt()"
          (ngModelChange)="entriesOpenAt.set($event)"
        />
        <label for="challenge-voting">{{ 'challenges.new.votingOpensAt' | transloco }}</label>
        <input
          id="challenge-voting"
          name="votingOpensAt"
          type="datetime-local"
          [ngModel]="votingOpensAt()"
          (ngModelChange)="votingOpensAt.set($event)"
        />
        <label for="challenge-close">{{ 'challenges.new.votingClosesAt' | transloco }}</label>
        <input
          id="challenge-close"
          name="votingClosesAt"
          type="datetime-local"
          [ngModel]="votingClosesAt()"
          (ngModelChange)="votingClosesAt.set($event)"
        />
        <small>{{ 'challenges.new.hint' | transloco }}</small>

        <div class="actions">
          <p-button
            icon="pi pi-check"
            type="submit"
            [label]="'challenges.new.submit' | transloco"
            [disabled]="!ready()"
            [loading]="sending()"
          />
          <a pButton severity="contrast" [outlined]="true" routerLink="/challenges"
            ><i class="pi pi-times" aria-hidden="true"></i
            >{{ 'challenges.new.cancel' | transloco }}</a
          >
        </div>
      </form>
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      max-width: var(--gc-page-narrow);
      margin-inline: auto;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .page-intro {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .form label {
      font-weight: 700;
    }
    .form select,
    .form input {
      min-height: 44px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
  `,
})
export class NewChallengePage {
  private readonly api = inject(ChallengesApi);
  private readonly router = inject(Router);

  protected readonly kinds = CHALLENGE_ENTRY_KINDS;
  protected readonly titleMax = CHALLENGE_TITLE_MAX_LENGTH;
  protected readonly themeMax = CHALLENGE_THEME_MAX_LENGTH;
  protected readonly name = signal('');
  protected readonly theme = signal('');
  protected readonly entryKind = signal<ChallengeEntryKind>('collection');
  protected readonly entriesOpenAt = signal('');
  protected readonly votingOpensAt = signal('');
  protected readonly votingClosesAt = signal('');
  protected readonly sending = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly ready = computed(
    () =>
      this.name().trim().length > 0 &&
      [this.entriesOpenAt(), this.votingOpensAt(), this.votingClosesAt()].every(
        (d) => toIso(d) !== null,
      ),
  );

  protected async submit(): Promise<void> {
    const dates = [this.entriesOpenAt(), this.votingOpensAt(), this.votingClosesAt()].map(toIso);
    const [entriesOpenAt, votingOpensAt, votingClosesAt] = dates;
    if (
      this.sending() ||
      !this.name().trim() ||
      !entriesOpenAt ||
      !votingOpensAt ||
      !votingClosesAt
    )
      return;
    this.sending.set(true);
    this.errorKey.set(null);
    try {
      const created = await firstValueFrom(
        this.api.create({
          title: this.name().trim(),
          theme: this.theme().trim(),
          entryKind: this.entryKind(),
          entriesOpenAt,
          votingOpensAt,
          votingClosesAt,
        }),
      );
      await this.router.navigate(['/challenges', created.id]);
    } catch (error) {
      this.errorKey.set(errorKeyOf(error));
    } finally {
      this.sending.set(false);
    }
  }
}

/** Un `datetime-local` es hora local sin zona: se pasa a ISO en UTC. */
function toIso(local: string): string | null {
  if (!local) return null;
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Un error de campo da su motivo concreto; si no, el código del problema. */
function errorKeyOf(error: unknown): string {
  return featureErrorKey('challenges', error);
}
