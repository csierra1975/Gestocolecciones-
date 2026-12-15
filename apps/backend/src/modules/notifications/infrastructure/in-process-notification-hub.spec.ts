import { Notification } from '../domain/notification.js';
import type { NotificationSink } from '../application/ports/notification-hub.js';
import { InProcessNotificationHub, MAX_STREAMS_PER_USER } from './in-process-notification-hub.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';

const notificationFor = (recipientId: string) => ({ recipientId }) as unknown as Notification;

describe('conexiones SSE', () => {
  it('reparte por persona, deja de enviar al darse de baja y cierra la más antigua al pasarse', () => {
    const hub = new InProcessNotificationHub();
    const closed: number[] = [];
    const received: string[] = [];
    const sinks = Array.from({ length: MAX_STREAMS_PER_USER + 1 }, (_, i) => ({
      send: (n: Notification) => received.push(`${i}:${n.recipientId}`),
      close: () => closed.push(i),
    }));
    const unsubscribers = sinks.map((sink) => hub.subscribe(ADA, sink));
    expect(closed).toEqual([0]);

    hub.publish(notificationFor(ADA), 1);
    expect(received).toEqual([`1:${ADA}`, `2:${ADA}`, `3:${ADA}`]);

    const off = hub.subscribe(BOB, { send: () => received.push('bob'), close: () => undefined });
    off();
    hub.publish(notificationFor(BOB), 1);
    expect(received).not.toContain('bob');

    unsubscribers.forEach((unsubscribe) => unsubscribe());
    hub.subscribe(ADA, sinks[0] as NotificationSink);
    hub.closeAll();
    expect(closed).toEqual([0, 0]);
  });
});
