import type {
  Cursor,
  MessagingRepository,
  Page,
} from '../application/ports/messaging-repository.js';
import { Conversation } from '../domain/conversation.js';
import { Message } from '../domain/message.js';

const iso = (date: Date) => date.toISOString();

/** `(fecha, id)` estrictamente anterior al cursor: orden descendente. */
const before = (value: Date, id: string, after?: Cursor) =>
  !after || iso(value) < after.value || (iso(value) === after.value && id < after.id);

/** Fake en memoria del puerto MessagingRepository. */
export class InMemoryMessagingRepository implements MessagingRepository {
  private readonly conversations = new Map<string, Conversation>();
  private readonly messages: Message[] = [];

  findConversation(id: string): Promise<Conversation | null> {
    return Promise.resolve(this.conversations.get(id) ?? null);
  }

  findBetween(firstId: string, secondId: string): Promise<Conversation | null> {
    const found = [...this.conversations.values()].find(
      (c) => c.includes(firstId) && c.includes(secondId),
    );
    return Promise.resolve(found ?? null);
  }

  saveWithMessage(conversation: Conversation, message: Message): Promise<void> {
    const next = conversation.toProps();
    const stored = this.conversations.get(conversation.id)?.toProps();
    const newest = !stored || next.lastMessageAt >= stored.lastMessageAt ? next : stored;
    this.conversations.set(
      conversation.id,
      Conversation.restore({
        ...next,
        lastMessageAt: newest.lastMessageAt,
        lastSenderId: newest.lastSenderId,
        lastPreview: newest.lastPreview,
        readAtA: latest(stored?.readAtA ?? null, next.readAtA),
        readAtB: latest(stored?.readAtB ?? null, next.readAtB),
      }),
    );
    this.messages.push(Message.restore(message.toProps()));
    return Promise.resolve();
  }

  saveRead(conversation: Conversation): Promise<void> {
    const next = conversation.toProps();
    const stored = this.conversations.get(conversation.id)?.toProps();
    if (!stored) return Promise.resolve();
    this.conversations.set(
      conversation.id,
      Conversation.restore({
        ...stored,
        readAtA: latest(stored.readAtA, next.readAtA),
        readAtB: latest(stored.readAtB, next.readAtB),
      }),
    );
    return Promise.resolve();
  }

  pageConversations(userId: string, limit: number, after?: Cursor): Promise<Page<Conversation>> {
    const ordered = [...this.conversations.values()]
      .filter((c) => c.includes(userId))
      .map((c) => c.toProps())
      .sort(
        (a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime() || b.id.localeCompare(a.id),
      )
      .filter((p) => before(p.lastMessageAt, p.id, after));
    const last = ordered.length > limit ? ordered[limit - 1] : undefined;
    return Promise.resolve({
      items: ordered.slice(0, limit).map((p) => Conversation.restore(p)),
      next: last ? { value: iso(last.lastMessageAt), id: last.id } : null,
    });
  }

  countUnread(userId: string): Promise<number> {
    return Promise.resolve(
      [...this.conversations.values()].filter((c) => c.includes(userId) && c.isUnreadFor(userId))
        .length,
    );
  }

  pageMessages(conversationId: string, limit: number, after?: Cursor): Promise<Page<Message>> {
    const ordered = this.messages
      .filter((m) => m.toProps().conversationId === conversationId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id))
      .filter((m) => before(m.createdAt, m.id, after));
    const last = ordered.length > limit ? ordered[limit - 1] : undefined;
    return Promise.resolve({
      items: ordered.slice(0, limit),
      next: last ? { value: iso(last.createdAt), id: last.id } : null,
    });
  }

  countRecipientsOfBody(senderId: string, body: string, since: Date): Promise<number> {
    const recipients = new Set<string>();
    for (const message of this.messages) {
      const p = message.toProps();
      if (p.senderId !== senderId || p.body !== body || p.createdAt <= since) continue;
      const conversation = this.conversations.get(p.conversationId);
      if (conversation) recipients.add(conversation.otherThan(senderId));
    }
    return Promise.resolve(recipients.size);
  }
}

/** Como `greatest` de PostgreSQL: la fecha más reciente, ignorando los nulos. */
function latest(a: Date | null, b: Date | null): Date | null {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}
