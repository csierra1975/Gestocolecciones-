import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { notificationSchema } from '@gestocolecciones/contracts';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../../core/auth/session.store';
import { API_BASE_URL } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { type AppNotification, NotificationsApi } from './notifications-api.service';
import { parseSse } from './sse';

interface NotificationsState {
  /** `null` hasta la primera carga. */
  items: AppNotification[] | null;
  unread: number;
  nextCursor: string | null;
  loadingMore: boolean;
  errorCode: string | null;
}

const initialState: NotificationsState = {
  items: null,
  unread: 0,
  nextCursor: null,
  loadingMore: false,
  errorCode: null,
};

export const MIN_RETRY_MS = 1000;
export const MAX_RETRY_MS = 30_000;

const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });

/**
 * Avisos de la sesión: la lista paginada y el contador, mantenidos al día con el flujo SSE.
 * `EventSource` no permite la cabecera `Authorization`, así que el flujo se lee con `fetch`.
 */
export const NotificationsStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ items }) => ({
    isEmpty: computed(() => items()?.length === 0),
  })),
  withMethods((store) => {
    const api = inject(NotificationsApi);
    const session = inject(SessionStore);
    const baseUrl = inject(API_BASE_URL);
    let controller: AbortController | null = null;

    const errorCodeOf = (error: unknown): string =>
      error instanceof ApiError ? error.code : 'unexpected_error';

    async function load(): Promise<void> {
      try {
        const page = await firstValueFrom(api.page());
        patchState(store, {
          items: page.items,
          unread: page.unread,
          nextCursor: page.nextCursor,
          errorCode: null,
        });
      } catch (error) {
        patchState(store, { errorCode: errorCodeOf(error) });
      }
    }

    function receive(data: string): void {
      let parsed: unknown;
      try {
        parsed = JSON.parse(data);
      } catch {
        return;
      }
      const payload = parsed as { notification?: unknown; unread?: unknown };
      const notification = notificationSchema.safeParse(payload.notification);
      if (!notification.success) return;
      const unread = typeof payload.unread === 'number' ? payload.unread : store.unread() + 1;
      const current = store.items() ?? [];
      patchState(store, {
        items: current.some((n) => n.id === notification.data.id)
          ? current
          : [notification.data, ...current],
        unread,
      });
    }

    /** Lee un flujo hasta que se cierra. Devuelve si llegó a conectar. */
    async function readOnce(signal: AbortSignal): Promise<boolean> {
      const token = session.accessToken();
      if (!token) return false;
      const response = await fetch(`${baseUrl}/me/notifications/stream`, {
        headers: { authorization: `Bearer ${token}`, accept: 'text/event-stream' },
        signal,
      });
      if (!response.ok || !response.body) return false;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) return true;
        buffer += decoder.decode(chunk.value, { stream: true });
        const { messages, rest } = parseSse(buffer);
        buffer = rest;
        for (const message of messages) {
          if (message.event === 'notification') receive(message.data);
        }
      }
    }

    async function run(signal: AbortSignal): Promise<void> {
      const stopped = (): boolean => signal.aborted;
      let delay = MIN_RETRY_MS;
      while (!stopped()) {
        const connected = await readOnce(signal).catch(() => false);
        if (stopped()) return;
        if (connected) {
          delay = MIN_RETRY_MS;
          // El servidor cierra cada cierto tiempo: se recarga por si se escapó algún aviso.
          await load();
        } else {
          await sleep(delay, signal);
          delay = Math.min(delay * 2, MAX_RETRY_MS);
        }
      }
    }

    return {
      load,

      /** Carga la lista y abre el flujo. Idempotente. */
      connect(): void {
        if (controller) return;
        controller = new AbortController();
        void load();
        void run(controller.signal);
      },

      /** Cierra el flujo y borra el estado (al cerrar sesión). */
      disconnect(): void {
        controller?.abort();
        controller = null;
        patchState(store, initialState);
      },

      async loadMore(): Promise<void> {
        const cursor = store.nextCursor();
        if (!cursor || store.loadingMore()) return;
        patchState(store, { loadingMore: true });
        try {
          const page = await firstValueFrom(api.page(cursor));
          patchState(store, {
            items: [...(store.items() ?? []), ...page.items],
            nextCursor: page.nextCursor,
            unread: page.unread,
          });
        } catch (error) {
          patchState(store, { errorCode: errorCodeOf(error) });
        } finally {
          patchState(store, { loadingMore: false });
        }
      },

      async markRead(id: string): Promise<void> {
        const target = store.items()?.find((n) => n.id === id);
        if (!target || target.read) return;
        try {
          await firstValueFrom(api.markRead(id));
          patchState(store, {
            items: (store.items() ?? []).map((n) => (n.id === id ? { ...n, read: true } : n)),
            unread: Math.max(0, store.unread() - 1),
          });
        } catch (error) {
          patchState(store, { errorCode: errorCodeOf(error) });
        }
      },

      async markAllRead(): Promise<void> {
        try {
          await firstValueFrom(api.markAllRead());
          patchState(store, {
            items: (store.items() ?? []).map((n) => ({ ...n, read: true })),
            unread: 0,
          });
        } catch (error) {
          patchState(store, { errorCode: errorCodeOf(error) });
        }
      },
    };
  }),
);
