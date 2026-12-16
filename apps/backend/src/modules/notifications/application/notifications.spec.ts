import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryBlockChecker } from '../../../shared-kernel/testing/in-memory-block-checker.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { InMemoryNotificationStore } from '../testing/in-memory-notification-store.js';
import { MAX_OUTBOX_ATTEMPTS, OUTBOX_LOCK_MS, retryDelayMs } from '../domain/outbox-event.js';
import type { Notification } from '../domain/notification.js';
import { notificationsFor } from './notification-rules.js';
import {
  ListNotifications,
  MarkAllNotificationsRead,
  MarkNotificationRead,
} from './notification-use-cases.js';
import { DispatchOutbox, EnqueueEvent } from './outbox-use-cases.js';
import type { NotificationHub, NotificationSink } from './ports/notification-hub.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const COLLECTION = '00000000-0000-7000-8000-00000000c001';
const ITEM = '00000000-0000-7000-8000-0000000a0001';
const at = new Date('2026-06-01T10:00:00.000Z');

const follow: { type: string; occurredAt: Date } & Record<string, unknown> = {
  type: 'FollowCreated',
  occurredAt: at,
  followerId: BOB,
  followeeId: ADA,
  followerHandle: 'bob',
  followerDisplayName: 'Bob',
};
const comment: { type: string; occurredAt: Date } & Record<string, unknown> = {
  type: 'CommentPosted',
  occurredAt: at,
  commentId: 'c1',
  authorId: BOB,
  authorHandle: 'bob',
  authorDisplayName: null,
  targetKind: 'items',
  targetId: ITEM,
  collectionId: COLLECTION,
  ownerId: ADA,
};

function setup() {
  const clock = new FixedClock(at);
  const store = new InMemoryNotificationStore();
  const subscribers = new Map<string, NotificationSink[]>();
  const hub: NotificationHub = {
    subscribe: (userId, sink) => {
      subscribers.set(userId, [...(subscribers.get(userId) ?? []), sink]);
      return () => undefined;
    },
    publish: (notification, unread) =>
      subscribers.get(notification.recipientId)?.forEach((sink) => sink.send(notification, unread)),
    closeAll: () => undefined,
  };
  const ids = new SequentialIdGenerator('00000000-0000-7000-8000-0000000000');
  const kicks: number[] = [];
  const blocks = new InMemoryBlockChecker();
  const reports: string[] = [];
  const sent: { userId: string; notification: Notification; unread: number }[] = [];
  const sink = (userId: string): NotificationSink => ({
    send: (notification, unread) => sent.push({ userId, notification, unread }),
    close: () => undefined,
  });
  return {
    clock,
    store,
    hub,
    sent,
    reports,
    kicks,
    sink,
    enqueue: new EnqueueEvent(store, ids, { kick: () => kicks.push(1) }),
    blocks,
    dispatch: new DispatchOutbox(store, store, hub, ids, clock, blocks, (m) => reports.push(m)),
    list: new ListNotifications(store),
    markRead: new MarkNotificationRead(store, clock),
    markAll: new MarkAllNotificationsRead(store, clock),
  };
}

describe('reglas de avisos', () => {
  const event = (type: string, payload: unknown) => ({
    id: 'e1',
    type,
    payload: JSON.parse(JSON.stringify(payload)) as unknown,
    createdAt: at,
    attempts: 1,
  });
  let n = 0;
  const id = () => `n${String((n += 1))}`;

  it('un seguimiento avisa a quien es seguida, con el alias de quien sigue', () => {
    const [notification] = notificationsFor(event('FollowCreated', follow), id);
    expect(notification?.toProps()).toMatchObject({
      recipientId: ADA,
      type: 'new_follower',
      payload: { actor: { handle: 'bob', displayName: 'Bob' }, collectionId: null, itemId: null },
      outboxEventId: 'e1',
    });
  });

  it('un comentario avisa a la dueña con el enlace al ítem o a la colección', () => {
    const [onItem] = notificationsFor(event('CommentPosted', comment), id);
    expect(onItem?.toProps().payload).toMatchObject({ collectionId: COLLECTION, itemId: ITEM });
    const [onCollection] = notificationsFor(
      event('CommentPosted', { ...comment, targetKind: 'collections', targetId: COLLECTION }),
      id,
    );
    expect(onCollection?.toProps().payload).toMatchObject({
      collectionId: COLLECTION,
      itemId: null,
    });
  });

  it('un logro conseguido avisa a la propia persona con el código del logro', () => {
    const unlocked = {
      type: 'AchievementUnlocked',
      occurredAt: at,
      userId: ADA,
      handle: 'ada',
      displayName: 'Ada',
      code: 'first_trade',
    };
    const [notification] = notificationsFor(event('AchievementUnlocked', unlocked), id);
    expect(notification?.toProps()).toMatchObject({
      recipientId: ADA,
      type: 'achievement_unlocked',
      payload: { actor: { handle: 'ada' }, achievement: 'first_trade' },
    });
    expect(
      notificationsFor(event('AchievementUnlocked', { ...unlocked, code: 'no_existe' }), id),
    ).toEqual([]);
  });

  it('nadie recibe avisos de lo que hace él mismo, ni de eventos mal formados o desconocidos', () => {
    expect(notificationsFor(event('CommentPosted', { ...comment, ownerId: BOB }), id)).toEqual([]);
    expect(notificationsFor(event('FollowCreated', { ...follow, followeeId: BOB }), id)).toEqual(
      [],
    );
    expect(notificationsFor(event('FollowCreated', { nada: true }), id)).toEqual([]);
    expect(notificationsFor(event('CommentPosted', 'texto'), id)).toEqual([]);
    expect(notificationsFor(event('Otro', follow), id)).toEqual([]);
  });
});

describe('outbox', () => {
  it('solo guarda los eventos que producen avisos y pide procesarlos', async () => {
    const s = setup();
    await s.enqueue.execute({ type: 'ItemAdded', occurredAt: at });
    expect(s.store.outboxState()).toEqual([]);
    expect(s.kicks).toHaveLength(0);
    await s.enqueue.execute(follow);
    expect(s.store.outboxState()).toHaveLength(1);
    expect(s.kicks).toHaveLength(1);
  });

  it('procesa el evento: crea el aviso, lo marca como procesado y lo reparte a las conexiones', async () => {
    const s = setup();
    s.hub.subscribe(ADA, s.sink(ADA));
    s.hub.subscribe(BOB, s.sink(BOB));
    await s.enqueue.execute(follow);

    expect(await s.dispatch.drain()).toEqual({ delivered: 1, failed: 0 });
    expect(s.store.outboxState()[0]).toMatchObject({ processed: true, failed: false });
    expect(s.sent.map((m) => [m.userId, m.unread, m.notification.toProps().type])).toEqual([
      [ADA, 1, 'new_follower'],
    ]);
    // Ya no queda nada pendiente.
    expect(await s.dispatch.drain()).toEqual({ delivered: 0, failed: 0 });
  });

  it('no avisa entre personas bloqueadas, aunque el evento sea de antes del bloqueo', async () => {
    const s = setup();
    s.hub.subscribe(ADA, s.sink(ADA));
    await s.enqueue.execute(follow);
    await s.enqueue.execute(comment);
    s.blocks.block(ADA, BOB);

    expect(await s.dispatch.drain()).toEqual({ delivered: 2, failed: 0 });
    expect(s.sent).toEqual([]);
    expect((await s.list.execute({ userId: ADA, limit: 10 })).items).toHaveLength(0);
  });

  it('si falla, reintenta más tarde sin duplicar y, al agotar los intentos, lo da por fallido', async () => {
    const s = setup();
    await s.enqueue.execute(follow);
    s.store.failNextComplete = true;
    expect(await s.dispatch.drain()).toEqual({ delivered: 0, failed: 0 });
    expect(s.store.outboxState()[0]).toMatchObject({ attempts: 1, processed: false });

    // Antes de la espera no se vuelve a intentar; después, sí.
    expect(await s.dispatch.drain()).toEqual({ delivered: 0, failed: 0 });
    s.clock.advance(retryDelayMs(1));
    expect(await s.dispatch.drain()).toEqual({ delivered: 1, failed: 0 });
    expect((await s.list.execute({ userId: ADA, limit: 10 })).items).toHaveLength(1);
  });

  it('un evento que siempre falla queda como fallido y se avisa', async () => {
    const s = setup();
    await s.enqueue.execute(follow);
    let failed = 0;
    for (let i = 0; i < MAX_OUTBOX_ATTEMPTS; i++) {
      s.store.failNextComplete = true;
      failed += (await s.dispatch.drain()).failed;
      s.clock.advance(Math.max(retryDelayMs(MAX_OUTBOX_ATTEMPTS), OUTBOX_LOCK_MS));
    }
    expect(failed).toBe(1);
    expect(s.store.outboxState()[0]).toMatchObject({ attempts: MAX_OUTBOX_ATTEMPTS, failed: true });
    expect(s.reports).toHaveLength(1);
    expect(await s.dispatch.drain()).toEqual({ delivered: 0, failed: 0 });
  });
});

describe('avisos', () => {
  it('lista, cuenta sin leer y marca como leídos solo los propios', async () => {
    const s = setup();
    await s.enqueue.execute(follow);
    await s.enqueue.execute(comment);
    await s.dispatch.drain();

    const page = await s.list.execute({ userId: ADA, limit: 10 });
    expect(page.unread).toBe(2);
    const first = page.items[0]?.notification.id ?? '';

    expect((await s.markRead.execute({ userId: BOB, id: first })).ok).toBe(false);
    expect((await s.markRead.execute({ userId: ADA, id: first })).ok).toBe(true);
    expect((await s.list.execute({ userId: ADA, limit: 10 })).unread).toBe(1);
    await s.markAll.execute({ userId: ADA });
    expect((await s.list.execute({ userId: ADA, limit: 10 })).unread).toBe(0);
  });
});
