import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../../core/auth/session.store';
import { ApiError } from '../../core/http/api-error';
import { featureErrorKey } from '../../core/http/feature-error-key';
import {
  ChallengesApi,
  type ChallengeDetail,
  type ChallengeEntry,
  type MyChallengeParticipation,
} from '../../data-access/challenges/challenges-api.service';
import { CollectionsApi } from '../../data-access/collections/collections-api.service';
import { PHASE_SEVERITY, phaseDate } from './challenge-dates';
import { BackLinkComponent } from '../../shared/ui/back-link.component';

interface Option {
  readonly id: string;
  readonly title: string;
}

/**
 * Un reto (`/challenges/:id`): tema, fechas e inscripciones públicas. Con sesión se inscribe
 * algo propio y público durante la inscripción y se vota una vez durante la votación.
 */
@Component({
  selector: 'app-challenge-page',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    TagModule,
    BackLinkComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <app-back-link link="/challenges" [label]="'challenges.back' | transloco" />
      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">{{ key | transloco }}</p-message>
      }

      @if (challenge(); as c) {
        <header class="head">
          <h1 class="page-title">{{ c.title }}</h1>
          <p-tag
            [severity]="severity[c.phase]"
            [value]="'challenges.phase.' + c.phase | transloco"
          />
        </header>
        @if (c.theme) {
          <p class="theme">{{ c.theme }}</p>
        }
        <p class="hint">
          {{ 'challenges.until.' + c.phase | transloco: { date: day(phaseDate(c)) } }} ·
          {{ 'challenges.kindHint.' + c.entryKind | transloco }}
        </p>

        @if (!session.isAuthenticated()) {
          @if (c.phase === 'entries' || c.phase === 'voting') {
            <p class="panel">
              <a pButton severity="contrast" [outlined]="true" routerLink="/auth/login"
                ><i class="pi pi-sign-in" aria-hidden="true"></i
                >{{ 'challenges.signIn' | transloco }}</a
              >
            </p>
          }
        } @else if (c.phase === 'entries' && me() && !me()?.entryId) {
          <form class="panel enter" (ngSubmit)="enter()">
            <h2 class="section-title">{{ 'challenges.enter.title' | transloco }}</h2>
            @if (collections(); as options) {
              @if (options.length === 0) {
                <p>{{ 'challenges.enter.noPublic' | transloco }}</p>
              } @else {
                <label for="enter-collection">{{
                  'challenges.enter.collection' | transloco
                }}</label>
                <select
                  id="enter-collection"
                  name="collection"
                  [ngModel]="collectionId()"
                  (ngModelChange)="pickCollection($event)"
                >
                  <option value="">{{ 'challenges.enter.choose' | transloco }}</option>
                  @for (o of options; track o.id) {
                    <option [value]="o.id">{{ o.title }}</option>
                  }
                </select>
                @if (c.entryKind === 'item' && items(); as list) {
                  <label for="enter-item">{{ 'challenges.enter.item' | transloco }}</label>
                  <select
                    id="enter-item"
                    name="item"
                    [ngModel]="itemId()"
                    (ngModelChange)="itemId.set($event)"
                  >
                    <option value="">{{ 'challenges.enter.choose' | transloco }}</option>
                    @for (o of list; track o.id) {
                      <option [value]="o.id">{{ o.title }}</option>
                    }
                  </select>
                }
                <p-button
                  icon="pi pi-check"
                  type="submit"
                  [label]="'challenges.enter.submit' | transloco"
                  [disabled]="!targetId()"
                  [loading]="busy()"
                />
              }
            }
          </form>
        } @else if (c.phase === 'voting' && me()?.votedEntryId === null) {
          <p class="panel">{{ 'challenges.vote.hint' | transloco }}</p>
        }

        <h2 class="section-title">
          {{ 'challenges.entries' | transloco: { count: c.entries.length } }}
        </h2>
        @if (c.entries.length === 0) {
          <p class="panel">{{ 'challenges.noEntries' | transloco }}</p>
        }
        <ul class="entries">
          @for (e of c.entries; track e.id) {
            <li class="entry gc-card" [class.entry--winner]="e.winner">
              <div class="entry__text">
                <p class="entry__head">
                  <a [routerLink]="link(e)">{{ e.title }}</a>
                  @if (e.winner) {
                    <p-tag severity="success" [value]="'challenges.winner' | transloco" />
                  }
                  @if (me()?.entryId === e.id) {
                    <p-tag severity="info" [value]="'challenges.yours' | transloco" />
                  }
                  @if (me()?.votedEntryId === e.id) {
                    <p-tag severity="secondary" [value]="'challenges.vote.yours' | transloco" />
                  }
                </p>
                <p class="hint">
                  <a [routerLink]="['/u', e.owner.handle]">{{
                    e.owner.displayName ?? '@' + e.owner.handle
                  }}</a>
                  @if (e.votes !== null) {
                    · {{ 'challenges.votes' | transloco: { count: e.votes } }}
                  }
                </p>
              </div>
              @if (canVote(e)) {
                <p-button
                  icon="pi pi-thumbs-up"
                  [outlined]="true"
                  [label]="'challenges.vote.submit' | transloco"
                  [ariaLabel]="'challenges.vote.named' | transloco: { title: e.title }"
                  [loading]="busy()"
                  (onClick)="vote(e)"
                />
              }
            </li>
          }
        </ul>
      } @else if (!errorKey()) {
        <p-skeleton height="12rem" />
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
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .theme,
    .hint,
    .entry p {
      margin: 0;
    }
    .hint {
      color: var(--p-text-muted-color);
    }
    .section-title {
      margin: 0.5rem 0 0;
      font-size: 1.25rem;
    }
    .panel {
      margin: 0;
      padding: 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
    }
    .enter {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .enter label {
      font-weight: 700;
    }
    .enter select {
      min-height: 44px;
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
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
    }
    .entry--winner {
      box-shadow: var(--gc-shadow-pop);
    }
    .entry__text {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      min-width: 0;
    }
    .entry__head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      font-weight: 800;
    }
  `,
})
export class ChallengePage {
  readonly id = input.required<string>();

  private readonly api = inject(ChallengesApi);
  private readonly collectionsApi = inject(CollectionsApi);
  private readonly transloco = inject(TranslocoService);
  protected readonly session = inject(SessionStore);

  protected readonly severity = PHASE_SEVERITY;
  protected readonly phaseDate = phaseDate;
  protected readonly challenge = signal<ChallengeDetail | null>(null);
  protected readonly me = signal<MyChallengeParticipation | null>(null);
  protected readonly collections = signal<Option[] | null>(null);
  protected readonly items = signal<Option[] | null>(null);
  protected readonly collectionId = signal('');
  protected readonly itemId = signal('');
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly targetId = computed(() =>
    this.challenge()?.entryKind === 'item' ? this.itemId() : this.collectionId(),
  );

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.load(id));
    });
  }

  protected day(iso: string): string {
    return new Date(iso).toLocaleString(this.transloco.getActiveLang(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  }

  protected link(entry: ChallengeEntry): unknown[] {
    return entry.itemId
      ? ['/c', entry.collectionId, 'items', entry.itemId]
      : ['/c', entry.collectionId];
  }

  protected canVote(entry: ChallengeEntry): boolean {
    const me = this.me();
    return (
      this.challenge()?.phase === 'voting' &&
      me !== null &&
      me.votedEntryId === null &&
      me.entryId !== entry.id
    );
  }

  protected async pickCollection(id: string): Promise<void> {
    this.collectionId.set(id);
    this.itemId.set('');
    this.items.set(null);
    if (!id || this.challenge()?.entryKind !== 'item') return;
    try {
      const page = await firstValueFrom(this.collectionsApi.listItems(id, {}));
      this.items.set(page.items.map((i) => ({ id: i.id, title: i.title })));
    } catch {
      this.errorKey.set('challenges.errors.load_failed');
    }
  }

  protected async enter(): Promise<void> {
    const target = this.targetId();
    if (this.busy() || !target) return;
    await this.act(async () => {
      const created = await firstValueFrom(this.api.enter(this.id(), target));
      this.me.update((me) => (me ? { ...me, entryId: created.id } : me));
      this.challenge.set(await firstValueFrom(this.api.get(this.id())));
    });
  }

  protected async vote(entry: ChallengeEntry): Promise<void> {
    if (this.busy()) return;
    await this.act(async () => {
      await firstValueFrom(this.api.vote(this.id(), entry.id));
      this.me.update((me) => (me ? { ...me, votedEntryId: entry.id } : me));
    });
  }

  private async act(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.errorKey.set(null);
    try {
      await work();
    } catch (error) {
      this.errorKey.set(featureErrorKey('challenges', error));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(id: string): Promise<void> {
    this.challenge.set(null);
    this.me.set(null);
    this.errorKey.set(null);
    try {
      const challenge = await firstValueFrom(this.api.get(id));
      this.challenge.set(challenge);
      if (!this.session.isAuthenticated() || challenge.phase === 'upcoming') return;
      this.me.set(await firstValueFrom(this.api.mine(id)));
      if (challenge.phase === 'entries') {
        const own = await firstValueFrom(this.collectionsApi.listCollections());
        this.collections.set(
          own.filter((c) => c.visibility === 'public').map((c) => ({ id: c.id, title: c.name })),
        );
      }
    } catch (error) {
      this.errorKey.set(
        error instanceof ApiError && error.status === 404
          ? 'challenges.errors.challenge_not_found'
          : 'challenges.errors.load_failed',
      );
    }
  }
}
