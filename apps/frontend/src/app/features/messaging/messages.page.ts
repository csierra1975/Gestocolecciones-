import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { MESSAGE_MAX_LENGTH } from '../../data-access/messaging/messaging-api.service';
import { MessagingStore } from '../../data-access/messaging/messaging.store';
import { relativeTime } from '../../shared/format/relative-time';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { MessageTextComponent } from './message-text.component';
import { BackLinkComponent } from '../../shared/ui/back-link.component';

/**
 * Mensajes privados (`/messages`, `/messages/:id` y `/messages?to=alias` para escribir a alguien
 * por primera vez). Lista a un lado y conversación al otro; en pantallas pequeñas, una a la vez.
 */
@Component({
  selector: 'app-messages-page',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    SkeletonModule,
    TextareaModule,
    AvatarComponent,
    MessageTextComponent,
    BackLinkComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page" [class.page--thread]="id() || to()">
      @if (id() || to()) {
        <app-back-link class="back" link="/messages" [label]="'messages.back' | transloco" />
      }
      <h1 class="page-title">{{ 'messages.title' | transloco }}</h1>
      <div class="layout">
        <nav class="list" [attr.aria-label]="'messages.list' | transloco">
          @if (store.conversations(); as conversations) {
            @if (conversations.length === 0) {
              <p class="panel">{{ 'messages.empty' | transloco }}</p>
            }
            <ul class="list__items">
              @for (c of conversations; track c.id) {
                <li>
                  <a
                    class="conversation"
                    [class.conversation--active]="c.id === id()"
                    [class.gc-vivid]="c.id === id()"
                    [class.conversation--unread]="c.unread"
                    [routerLink]="['/messages', c.id]"
                    [attr.aria-current]="c.id === id() ? 'page' : null"
                  >
                    <app-avatar
                      [handle]="c.with.handle"
                      [name]="c.with.displayName"
                      size="2.5rem"
                    />
                    <span class="conversation__text">
                      <span class="conversation__who">{{
                        c.with.displayName || '@' + c.with.handle
                      }}</span>
                      <span class="conversation__preview">{{
                        c.lastMessage.mine
                          ? ('messages.you' | transloco) + ' ' + c.lastMessage.preview
                          : c.lastMessage.preview
                      }}</span>
                    </span>
                    @if (c.unread) {
                      <span
                        class="dot"
                        role="img"
                        [attr.aria-label]="'messages.unread' | transloco"
                      ></span>
                    }
                  </a>
                </li>
              }
            </ul>
            @if (store.conversationsCursor()) {
              <p-button
                icon="pi pi-chevron-down"
                [label]="'collections.items.loadMore' | transloco"
                [outlined]="true"
                [loading]="store.loadingMore()"
                (onClick)="store.loadMoreConversations()"
              />
            }
          } @else if (!store.errorKey()) {
            <p-skeleton height="4rem" />
          }
        </nav>

        <div class="thread" [class.panel]="id() || to()" aria-live="polite">
          @if (to(); as handle) {
            <h2 class="thread__title">{{ 'messages.newTo' | transloco: { handle } }}</h2>
          } @else if (current(); as c) {
            <header class="thread__header">
              <app-avatar [handle]="c.with.handle" [name]="c.with.displayName" size="2.5rem" />
              <a [routerLink]="['/u', c.with.handle]">{{
                c.with.displayName || '@' + c.with.handle
              }}</a>
            </header>
          } @else if (!id()) {
            <p class="panel">{{ 'messages.pick' | transloco }}</p>
          }

          @if (id() && !to()) {
            @if (store.messages(); as messages) {
              @if (store.olderCursor()) {
                <p-button
                  icon="pi pi-chevron-up"
                  class="older"
                  [label]="'messages.older' | transloco"
                  [outlined]="true"
                  [loading]="store.loadingMore()"
                  (onClick)="store.loadOlder()"
                />
              }
              <ol class="messages">
                @for (m of messages; track m.id) {
                  <li class="message" [class.message--mine]="m.mine" [class.gc-vivid]="m.mine">
                    <app-message-text [text]="m.body" />
                    <time [attr.datetime]="m.createdAt">{{ when(m.createdAt) }}</time>
                  </li>
                }
              </ol>
            } @else if (!store.errorKey()) {
              <p-skeleton height="6rem" />
            }
          }

          @if (store.errorKey(); as key) {
            <p-message severity="error">{{ key | transloco }}</p-message>
          }

          @if (id() || to()) {
            <form class="composer" (ngSubmit)="send()">
              <label class="composer__label" for="message-body">{{
                'messages.label' | transloco
              }}</label>
              <textarea
                pTextarea
                id="message-body"
                name="body"
                rows="3"
                [maxlength]="max"
                [(ngModel)]="draft"
                [placeholder]="'messages.placeholder' | transloco"
              ></textarea>
              <small class="composer__hint">{{ 'messages.hint' | transloco }}</small>
              <div class="composer__actions">
                <small>{{ draft.length }} / {{ max }}</small>
                <p-button
                  icon="pi pi-send"
                  type="submit"
                  [label]="'messages.send' | transloco"
                  [loading]="store.sending()"
                  [disabled]="draft.trim().length === 0"
                />
              </div>
            </form>
          }
        </div>
      </div>
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .page-title {
      margin: 0;
      font-size: clamp(2rem, 5vw, 2.75rem);
    }
    .layout {
      display: grid;
      gap: 1rem;
      grid-template-columns: minmax(0, 1fr);
    }
    @media (min-width: 48rem) {
      .layout {
        grid-template-columns: 20rem minmax(0, 1fr);
        align-items: start;
      }
    }
    @media (max-width: 47.99rem) {
      .page--thread .list {
        display: none;
      }
      .page:not(.page--thread) .thread {
        display: none;
      }
    }
    @media (min-width: 48rem) {
      .back {
        display: none;
      }
    }
    .list,
    .thread {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      min-width: 0;
    }
    .list__items,
    .messages {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .conversation {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 44px;
      padding: 0.625rem 0.75rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
      color: inherit;
      box-shadow: var(--gc-shadow-pop);
    }
    .conversation,
    .conversation:hover {
      text-decoration: none;
    }
    .conversation--active {
      color: var(--gc-on-color);
      background: var(--gc-sky);
    }
    .conversation__text {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
    }
    .conversation__who {
      font-weight: 800;
    }
    .conversation--unread .conversation__preview {
      font-weight: 700;
    }
    .conversation__preview {
      overflow: hidden;
      color: var(--p-text-muted-color);
      font-size: 0.875rem;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .dot {
      flex: none;
      width: 0.75rem;
      height: 0.75rem;
      border: 2px solid var(--gc-ink);
      border-radius: 50%;
      background: var(--gc-coral);
    }
    .thread__title {
      margin: 0;
    }
    .thread__header {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      font-weight: 800;
    }
    .message {
      align-self: flex-start;
      max-width: min(90%, 36rem);
      padding: 0.625rem 0.875rem;
      border: var(--gc-outline);
      border-radius: var(--gc-radius-panel);
      background: var(--gc-card);
    }
    .message--mine {
      align-self: flex-end;
      background: var(--gc-sun);
    }
    .message time {
      display: block;
      margin-top: 0.25rem;
      color: var(--p-text-muted-color);
      font-size: 0.75rem;
    }
    .composer {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .composer__label {
      font-weight: 700;
    }
    .composer__hint {
      color: var(--p-text-muted-color);
    }
    .composer__actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
  `,
})
export class MessagesPage {
  /** De la ruta `/messages/:id`. */
  readonly id = input<string>();
  /** De `?to=alias`: escribir a alguien por primera vez. */
  readonly to = input<string>();

  protected readonly store = inject(MessagingStore);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  protected readonly max = MESSAGE_MAX_LENGTH;
  protected draft = '';
  protected readonly current = computed(
    () => this.store.conversations()?.find((c) => c.id === this.id()) ?? null,
  );

  constructor() {
    void this.store.loadConversations();
    effect(() => {
      const id = this.id();
      if (id) void this.store.openThread(id);
      else this.store.closeThread();
    });
  }

  protected when(iso: string): string {
    return relativeTime(iso, this.transloco.getActiveLang());
  }

  protected async send(): Promise<void> {
    const body = this.draft.trim();
    if (body.length === 0) return;
    const handle = this.to();
    if (handle) {
      const id = await this.store.start(handle, body);
      if (id) {
        this.draft = '';
        await this.router.navigate(['/messages', id]);
      }
    } else if (await this.store.send(body)) {
      this.draft = '';
    }
  }
}
