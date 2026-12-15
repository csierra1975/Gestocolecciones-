import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { type Conversation, type Message, MessagingApi } from './messaging-api.service';

interface MessagingState {
  /** `null` hasta la primera carga. */
  conversations: Conversation[] | null;
  conversationsCursor: string | null;
  unread: number;
  /** Conversación abierta y sus mensajes (del más antiguo al más reciente). */
  threadId: string | null;
  messages: Message[] | null;
  olderCursor: string | null;
  loadingMore: boolean;
  sending: boolean;
  /** Clave de error de la última acción, ya lista para traducir. */
  errorKey: string | null;
}

const initialState: MessagingState = {
  conversations: null,
  conversationsCursor: null,
  unread: 0,
  threadId: null,
  messages: null,
  olderCursor: null,
  loadingMore: false,
  sending: false,
  errorKey: null,
};

/** Las normas de envío dan su motivo en el primer error de campo: se traduce ese. */
export function errorKeyOf(error: unknown): string {
  if (!(error instanceof ApiError)) return 'errors.unexpected_error';
  const reason = error.problem?.errors?.[0]?.code ?? error.code;
  return `messages.errors.${reason}`;
}

/** Conversaciones y mensajes privados de la sesión. */
export const MessagingStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withMethods((store) => {
    const api = inject(MessagingApi);

    /** Pone la conversación al principio de la lista con sus datos nuevos. */
    const upsert = (conversation: Conversation): void => {
      const rest = (store.conversations() ?? []).filter((c) => c.id !== conversation.id);
      patchState(store, { conversations: [conversation, ...rest] });
    };

    return {
      async loadConversations(): Promise<void> {
        try {
          const page = await firstValueFrom(api.conversations());
          patchState(store, {
            conversations: page.items,
            conversationsCursor: page.nextCursor,
            unread: page.unread,
            errorKey: null,
          });
        } catch (error) {
          patchState(store, { errorKey: errorKeyOf(error) });
        }
      },

      async loadMoreConversations(): Promise<void> {
        const cursor = store.conversationsCursor();
        if (!cursor || store.loadingMore()) return;
        patchState(store, { loadingMore: true });
        try {
          const page = await firstValueFrom(api.conversations(cursor));
          patchState(store, {
            conversations: [...(store.conversations() ?? []), ...page.items],
            conversationsCursor: page.nextCursor,
            unread: page.unread,
          });
        } catch (error) {
          patchState(store, { errorKey: errorKeyOf(error) });
        } finally {
          patchState(store, { loadingMore: false });
        }
      },

      /** Abre una conversación: carga sus mensajes y la marca como leída. */
      async openThread(id: string): Promise<void> {
        patchState(store, { threadId: id, messages: null, olderCursor: null, errorKey: null });
        try {
          const page = await firstValueFrom(api.messages(id));
          if (store.threadId() !== id) return;
          patchState(store, { messages: [...page.items].reverse(), olderCursor: page.nextCursor });
          const current = store.conversations()?.find((c) => c.id === id);
          if (current?.unread) {
            await firstValueFrom(api.markRead(id));
            patchState(store, {
              conversations: (store.conversations() ?? []).map((c) =>
                c.id === id ? { ...c, unread: false } : c,
              ),
              unread: Math.max(0, store.unread() - 1),
            });
          }
        } catch (error) {
          patchState(store, { errorKey: errorKeyOf(error), messages: [] });
        }
      },

      closeThread(): void {
        patchState(store, { threadId: null, messages: null, olderCursor: null, errorKey: null });
      },

      async loadOlder(): Promise<void> {
        const id = store.threadId();
        const cursor = store.olderCursor();
        if (!id || !cursor || store.loadingMore()) return;
        patchState(store, { loadingMore: true });
        try {
          const page = await firstValueFrom(api.messages(id, cursor));
          if (store.threadId() !== id) return;
          patchState(store, {
            messages: [...[...page.items].reverse(), ...(store.messages() ?? [])],
            olderCursor: page.nextCursor,
          });
        } catch (error) {
          patchState(store, { errorKey: errorKeyOf(error) });
        } finally {
          patchState(store, { loadingMore: false });
        }
      },

      /** Escribe en la conversación abierta. Devuelve si se envió. */
      async send(body: string): Promise<boolean> {
        const id = store.threadId();
        if (!id || store.sending()) return false;
        patchState(store, { sending: true, errorKey: null });
        try {
          const message = await firstValueFrom(api.send(id, body));
          patchState(store, { messages: [...(store.messages() ?? []), message] });
          const current = store.conversations()?.find((c) => c.id === id);
          if (current) {
            upsert({
              ...current,
              unread: false,
              updatedAt: message.createdAt,
              lastMessage: {
                preview: message.body.slice(0, 140),
                mine: true,
                createdAt: message.createdAt,
              },
            });
          }
          return true;
        } catch (error) {
          patchState(store, { errorKey: errorKeyOf(error) });
          return false;
        } finally {
          patchState(store, { sending: false });
        }
      },

      /** Escribe a una persona por su alias. Devuelve el id de la conversación si se envió. */
      async start(handle: string, body: string): Promise<string | null> {
        if (store.sending()) return null;
        patchState(store, { sending: true, errorKey: null });
        try {
          const { conversation } = await firstValueFrom(api.start(handle, body));
          upsert(conversation);
          return conversation.id;
        } catch (error) {
          patchState(store, { errorKey: errorKeyOf(error) });
          return null;
        } finally {
          patchState(store, { sending: false });
        }
      },

      clear(): void {
        patchState(store, initialState);
      },
    };
  }),
);
