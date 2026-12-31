import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  type OnInit,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { firstValueFrom } from 'rxjs';
import {
  AchievementsApi,
  type MyAchievement,
} from '../../data-access/achievements/achievements-api.service';

/** Mis logros (`/achievements`): los conseguidos, con su fecha, y lo que falta por conseguir. */
@Component({
  selector: 'app-achievements-page',
  imports: [TranslocoPipe, ButtonModule, MessageModule, SkeletonModule, TagModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <h1 class="page-title">{{ 'achievements.title' | transloco }}</h1>
      <p class="page-intro">{{ 'achievements.intro' | transloco }}</p>

      @if (errorKey(); as key) {
        <p-message severity="error" role="alert">
          {{ key | transloco }}
          @if (!list()) {
            <p-button
              icon="pi pi-refresh"
              [outlined]="true"
              [label]="'achievements.retry' | transloco"
              (onClick)="load()"
            />
          }
        </p-message>
      }

      @if (list(); as items) {
        <p class="summary" aria-live="polite">
          {{ 'achievements.summary' | transloco: { earned: earned(), total: items.length } }}
        </p>
        <ul class="entries">
          @for (a of items; track a.code) {
            <li class="entry gc-card" [class.entry--locked]="!a.earnedAt">
              <div class="entry__text">
                <p class="entry__name">
                  {{ 'achievements.codes.' + a.code + '.name' | transloco }}
                  @if (a.earnedAt) {
                    <p-tag severity="success" [value]="'achievements.earned' | transloco" />
                  } @else {
                    <p-tag severity="secondary" [value]="'achievements.locked' | transloco" />
                  }
                </p>
                <p class="entry__hint">
                  {{ 'achievements.codes.' + a.code + '.description' | transloco }}
                </p>
                @if (a.earnedAt) {
                  <p class="entry__hint">
                    {{ 'achievements.earnedOn' | transloco: { date: day(a.earnedAt) } }}
                  </p>
                }
              </div>
              @if (a.earnedAt) {
                <p-button
                  data-icon
                  [icon]="a.hidden ? 'pi pi-eye' : 'pi pi-eye-slash'"
                  [outlined]="true"
                  [label]="(a.hidden ? 'achievements.show' : 'achievements.hide') | transloco"
                  [ariaLabel]="
                    (a.hidden ? 'achievements.showNamed' : 'achievements.hideNamed')
                      | transloco: { name: 'achievements.codes.' + a.code + '.name' | transloco }
                  "
                  [loading]="busy() === a.code"
                  (onClick)="toggle(a)"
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
      max-width: var(--gc-page-narrow);
      margin-inline: auto;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .page-intro,
    .summary {
      margin: 0;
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
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 1rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      box-shadow: var(--gc-shadow-pop);
    }
    .entry--locked {
      box-shadow: none;
      border-style: dashed;
    }
    .entry__text {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      min-width: 0;
    }
    .entry p {
      margin: 0;
    }
    .entry__name {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      font-weight: 800;
    }
    .entry__hint {
      color: var(--p-text-muted-color);
    }
  `,
})
export class AchievementsPage implements OnInit {
  private readonly api = inject(AchievementsApi);
  private readonly transloco = inject(TranslocoService);

  protected readonly list = signal<MyAchievement[] | null>(null);
  protected readonly busy = signal<string | null>(null);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly earned = computed(() => (this.list() ?? []).filter((a) => a.earnedAt).length);

  ngOnInit(): void {
    void this.load();
  }

  protected day(iso: string): string {
    return new Date(iso).toLocaleDateString(this.transloco.getActiveLang(), { timeZone: 'UTC' });
  }

  protected async load(): Promise<void> {
    this.list.set(null);
    this.errorKey.set(null);
    try {
      this.list.set(await firstValueFrom(this.api.mine()));
    } catch {
      this.errorKey.set('achievements.errors.load_failed');
    }
  }

  protected async toggle(achievement: MyAchievement): Promise<void> {
    if (this.busy()) return;
    this.busy.set(achievement.code);
    this.errorKey.set(null);
    try {
      const changed = await firstValueFrom(
        this.api.setHidden(achievement.code, !achievement.hidden),
      );
      this.list.update((items) =>
        (items ?? []).map((a) => (a.code === changed.code ? changed : a)),
      );
    } catch {
      this.errorKey.set('achievements.errors.save_failed');
    } finally {
      this.busy.set(null);
    }
  }
}
