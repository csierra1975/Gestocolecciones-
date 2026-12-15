import { and, count, desc, eq, gt, or, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type {
  Cursor,
  MessagingRepository,
  Page,
} from '../../application/ports/messaging-repository.js';
import { Conversation } from '../../domain/conversation.js';
import { Message } from '../../domain/message.js';
import {
  conversations,
  messages,
  type ConversationRow,
  type MessageRow,
} from './messaging.schema.js';

export class DrizzleMessagingRepository implements MessagingRepository {
  constructor(private readonly db: Database) {}

  async findConversation(id: string): Promise<Conversation | null> {
    const [row] = await this.db
      .select()
      .from(conversations)
      .where(eq(conversations.id, id))
      .limit(1);
    return row ? toConversation(row) : null;
  }

  async findBetween(firstId: string, secondId: string): Promise<Conversation | null> {
    const [userA, userB] = [firstId, secondId].sort() as [string, string];
    const [row] = await this.db
      .select()
      .from(conversations)
      .where(and(eq(conversations.userA, userA), eq(conversations.userB, userB)))
      .limit(1);
    return row ? toConversation(row) : null;
  }

  async saveWithMessage(conversation: Conversation, message: Message): Promise<void> {
    const c = conversation.toProps();
    const m = message.toProps();
    await this.db.transaction(async (tx) => {
      await tx
        .insert(conversations)
        .values({ ...c })
        .onConflictDoUpdate({
          target: conversations.id,
          set: {
            lastMessageAt: c.lastMessageAt,
            lastSenderId: c.lastSenderId,
            lastPreview: c.lastPreview,
            readAtA: c.readAtA,
            readAtB: c.readAtB,
          },
        });
      await tx.insert(messages).values({ ...m });
    });
  }

  async saveRead(conversation: Conversation): Promise<void> {
    const c = conversation.toProps();
    await this.db
      .update(conversations)
      .set({ readAtA: c.readAtA, readAtB: c.readAtB })
      .where(eq(conversations.id, c.id));
  }

  async pageConversations(
    userId: string,
    limit: number,
    after?: Cursor,
  ): Promise<Page<Conversation>> {
    const conditions: SQL[] = [
      or(eq(conversations.userA, userId), eq(conversations.userB, userId)) as SQL,
    ];
    if (after) {
      conditions.push(
        sql`(${conversations.lastMessageAt}, ${conversations.id}) < (${new Date(after.value)}, ${after.id})`,
      );
    }
    const rows = await this.db
      .select()
      .from(conversations)
      .where(and(...conditions))
      .orderBy(desc(conversations.lastMessageAt), desc(conversations.id))
      .limit(limit + 1);
    const last = rows.length > limit ? rows[limit - 1] : undefined;
    return {
      items: rows.slice(0, limit).map(toConversation),
      next: last ? { value: last.lastMessageAt.toISOString(), id: last.id } : null,
    };
  }

  async countUnread(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(conversations)
      .where(
        or(
          and(
            eq(conversations.userA, userId),
            sql`${conversations.lastSenderId} <> ${userId}`,
            or(
              sql`${conversations.readAtA} is null`,
              sql`${conversations.readAtA} < ${conversations.lastMessageAt}`,
            ),
          ),
          and(
            eq(conversations.userB, userId),
            sql`${conversations.lastSenderId} <> ${userId}`,
            or(
              sql`${conversations.readAtB} is null`,
              sql`${conversations.readAtB} < ${conversations.lastMessageAt}`,
            ),
          ),
        ),
      );
    return row?.total ?? 0;
  }

  async pageMessages(
    conversationId: string,
    limit: number,
    after?: Cursor,
  ): Promise<Page<Message>> {
    const conditions: SQL[] = [eq(messages.conversationId, conversationId)];
    if (after) {
      conditions.push(
        sql`(${messages.createdAt}, ${messages.id}) < (${new Date(after.value)}, ${after.id})`,
      );
    }
    const rows = await this.db
      .select()
      .from(messages)
      .where(and(...conditions))
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(limit + 1);
    const last = rows.length > limit ? rows[limit - 1] : undefined;
    return {
      items: rows.slice(0, limit).map(toMessage),
      next: last ? { value: last.createdAt.toISOString(), id: last.id } : null,
    };
  }

  async countRecipientsOfBody(senderId: string, body: string, since: Date): Promise<number> {
    const [row] = await this.db
      .select({
        total: sql<number>`count(distinct case when ${conversations.userA} = ${senderId} then ${conversations.userB} else ${conversations.userA} end)::int`,
      })
      .from(messages)
      .innerJoin(conversations, eq(conversations.id, messages.conversationId))
      .where(
        and(
          eq(messages.senderId, senderId),
          eq(messages.body, body),
          gt(messages.createdAt, since),
        ),
      );
    return row?.total ?? 0;
  }
}

function toConversation(row: ConversationRow): Conversation {
  return Conversation.restore({ ...row });
}

function toMessage(row: MessageRow): Message {
  return Message.restore({ ...row });
}
