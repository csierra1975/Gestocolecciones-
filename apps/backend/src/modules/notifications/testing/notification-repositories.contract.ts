import type { NotificationRepository } from '../application/ports/notification-repository.js';
import type { OutboxRepository } from '../application/ports/outbox-repository.js';
import { Notification } from '../domain/notification.js';

export const NOTIF_ADA = '00000000-0000-7000-8000-000000000001';
export const NOTIF_BOB = '00000000-0000-7000-8000-000000000002';
const eventId = (n: number) => `00000000-0000-7000-8000-0000000e000${String(n)}`;
const notifId = (n: number) => `00000000-0000-7000-8000-0000000f000${String(n)}`;
const at = (minutes: number) => new Date(Date.UTC(2026, 5, 1, 10, minutes));
const LOCK = 30_000;

const aNotification = (n: number, recipientId = NOTIF_ADA, event = n, minutes = n) =>
  Notification.create({
    id: notifId(n),
    recipientId,
    type: 'new_follower',
    payload: { actor: { handle: 'bob', displayName: null }, collectionId: null, itemId: null },
    outboxEventId: eventId(event),
    createdAt: at(minutes),
  });

/** Contrato del outbox y de los avisos, para el fake y PostgreSQL. */
export function notificationRepositoriesContract(
  name: string,
  setup: () => Promise<{ outbox: OutboxRepository; notifications: NotificationRepository }>,
) {
  describe(`OutboxRepository (${name})`, () => {
    let outbox: OutboxRepository;
    let notifications: NotificationRepository;

    beforeEach(async () => {
      ({ outbox, notifications } = await setup());
    });

    const enqueue = (n: number) =>
      outbox.enqueue({ id: eventId(n), type: 'FollowCreated', payload: { n }, createdAt: at(n) });

    it('reclama por orden, cuenta un intento y no entrega dos veces lo reservado', async () => {
      await enqueue(1);
      await enqueue(2);
      await enqueue(3);
      const first = await outbox.claim(2, at(10), LOCK);
      expect(first.map((e) => [e.id, e.attempts])).toEqual([
        [eventId(1), 1],
        [eventId(2), 1],
      ]);
      expect(first[0]?.payload).toEqual({ n: 1 });
      expect((await outbox.claim(5, at(10), LOCK)).map((e) => e.id)).toEqual([eventId(3)]);
      expect(await outbox.claim(5, at(10), LOCK)).toEqual([]);
    });

    it('una reserva vencida se vuelve a reclamar con un intento más', async () => {
      await enqueue(1);
      await outbox.claim(1, at(10), LOCK);
      expect(await outbox.claim(1, new Date(at(10).getTime() + LOCK - 1), LOCK)).toEqual([]);
      const again = await outbox.claim(1, new Date(at(10).getTime() + LOCK), LOCK);
      expect(again.map((e) => e.attempts)).toEqual([2]);
    });

    it('al completar guarda los avisos y no reclama el evento; no duplica por reintento', async () => {
      await enqueue(1);
      await outbox.claim(1, at(10), LOCK);
      await outbox.complete(eventId(1), [aNotification(1)], at(11));
      await outbox.complete(eventId(1), [aNotification(2, NOTIF_ADA, 1)], at(12));
      expect(await outbox.claim(5, at(20), LOCK)).toEqual([]);
      expect(await notifications.unreadCount(NOTIF_ADA)).toBe(1);
    });

    it('tras un fallo espera antes de reintentar y, agotados los intentos, queda fallido', async () => {
      await enqueue(1);
      await outbox.claim(1, at(10), LOCK);
      expect(await outbox.release(eventId(1), 2, at(10))).toBe('retry');
      expect(await outbox.claim(1, at(10), LOCK)).toEqual([]);
      const retried = await outbox.claim(1, at(11), LOCK);
      expect(retried.map((e) => e.attempts)).toEqual([2]);
      expect(await outbox.release(eventId(1), 2, at(11))).toBe('failed');
      expect(await outbox.claim(1, at(59), LOCK)).toEqual([]);
    });
  });

  describe(`NotificationRepository (${name})`, () => {
    let outbox: OutboxRepository;
    let notifications: NotificationRepository;

    beforeEach(async () => {
      ({ outbox, notifications } = await setup());
      for (const n of [1, 2, 3, 4]) {
        await outbox.enqueue({
          id: eventId(n),
          type: 'FollowCreated',
          payload: {},
          createdAt: at(n),
        });
      }
      await outbox.complete(eventId(1), [aNotification(1)], at(20));
      await outbox.complete(eventId(2), [aNotification(2)], at(20));
      await outbox.complete(eventId(3), [aNotification(3)], at(20));
      await outbox.complete(eventId(4), [aNotification(4, NOTIF_BOB)], at(20));
    });

    it('pagina del más reciente al más antiguo y solo los de la destinataria', async () => {
      const first = await notifications.page({ recipientId: NOTIF_ADA, limit: 2 });
      expect(first.items.map((i) => i.notification.id)).toEqual([notifId(3), notifId(2)]);
      expect(first.next).toEqual({ value: at(2).toISOString(), id: notifId(2) });
      const second = await notifications.page({
        recipientId: NOTIF_ADA,
        limit: 2,
        ...(first.next ? { after: first.next } : {}),
      });
      expect(second.items.map((i) => i.notification.id)).toEqual([notifId(1)]);
      expect(second.next).toBeNull();
    });

    it('cuenta y marca como leídos, solo los propios', async () => {
      expect(await notifications.unreadCount(NOTIF_ADA)).toBe(3);
      expect(await notifications.markRead(NOTIF_ADA, notifId(1), at(30))).toBe(true);
      expect(await notifications.markRead(NOTIF_ADA, notifId(1), at(31))).toBe(true);
      expect(await notifications.markRead(NOTIF_ADA, notifId(4), at(30))).toBe(false);
      expect(
        await notifications.markRead(NOTIF_ADA, '00000000-0000-7000-8000-00000000dead', at(30)),
      ).toBe(false);
      expect(await notifications.unreadCount(NOTIF_ADA)).toBe(2);
      const page = await notifications.page({ recipientId: NOTIF_ADA, limit: 10 });
      expect(page.items.map((i) => i.read)).toEqual([false, false, true]);

      await notifications.markAllRead(NOTIF_ADA, at(40));
      expect(await notifications.unreadCount(NOTIF_ADA)).toBe(0);
      expect(await notifications.unreadCount(NOTIF_BOB)).toBe(1);
    });
  });
}
