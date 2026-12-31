import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { firstValueFrom } from 'rxjs';
import {
  type BlockedPage,
  ModerationApi,
} from '../../data-access/moderation/moderation-api.service';
import { BackLinkComponent } from '../../shared/ui/back-link.component';
import { AvatarComponent } from '../../shared/ui/avatar.component';

type Blocked = BlockedPage['items'][number];

/** Personas bloqueadas (`/account/blocks`), para poder desbloquearlas. */
@Component({
  selector: 'app-blocks-page',
  imports: [
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    AvatarComponent,
    BackLinkComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <app-back-link link="/account" [label]="'profile.backToAccount' | transloco" />
      <h1 class="page-title">{{ 'moderation.blocks.title' | transloco }}</h1>
      <p class="page-intro">{{ 'moderation.blocks.intro' | transloco }}</p>
      @if (failed()) {
        <p-message severity="error">{{ 'errors.network_error' | transloco }}</p-message>
      }
      @if (people(); as list) {
        @if (list.length === 0) {
          <p class="panel">{{ 'moderation.blocks.empty' | transloco }}</p>
        }
        <ul class="people">
          @for (person of list; track person.handle) {
            <li class="person gc-card">
              <app-avatar [handle]="person.handle" [name]="person.displayName" size="2.5rem" />
              <a [routerLink]="['/u', person.handle]">{{
                person.displayName || '@' + person.handle
              }}</a>
              <p-button
                icon="pi pi-check"
                [label]="'moderation.unblock' | transloco"
                [outlined]="true"
                [loading]="busy() === person.handle"
                (onClick)="unblock(person)"
              />
            </li>
          }
        </ul>
        @if (nextCursor(); as cursor) {
          <p-button
            icon="pi pi-chevron-down"
            [label]="'collections.items.loadMore' | transloco"
            [outlined]="true"
            (onClick)="more(cursor)"
          />
        }
      } @else if (!failed()) {
        <p-skeleton height="4rem" />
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
    .page-intro {
      margin: 0;
      color: var(--p-text-muted-color);
    }
    .people {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .person {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.75rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
    }
    .person a {
      flex: 1;
      font-weight: 700;
      overflow-wrap: anywhere;
    }
  `,
})
export class BlocksPage {
  private readonly api = inject(ModerationApi);
  protected readonly people = signal<Blocked[] | null>(null);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.blocks());
      this.people.set(page.items);
      this.nextCursor.set(page.nextCursor);
    } catch {
      this.failed.set(true);
    }
  }

  protected async more(cursor: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.blocks(cursor));
      this.people.update((current) => [...(current ?? []), ...page.items]);
      this.nextCursor.set(page.nextCursor);
    } catch {
      this.failed.set(true);
    }
  }

  protected async unblock(person: Blocked): Promise<void> {
    if (this.busy()) return;
    this.busy.set(person.handle);
    this.failed.set(false);
    try {
      await firstValueFrom(this.api.unblock(person.handle));
      this.people.update((current) => (current ?? []).filter((p) => p.handle !== person.handle));
    } catch {
      this.failed.set(true);
    } finally {
      this.busy.set(null);
    }
  }
}
