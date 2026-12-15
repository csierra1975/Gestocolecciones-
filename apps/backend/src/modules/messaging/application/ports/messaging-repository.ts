import type { Conversation } from '../../domain/conversation.js';
import type { Message } from '../../domain/message.js';

export interface Cursor {
  /** Fecha ISO del último elemento de la página. */
  readonly value: string;
  readonly id: string;
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly next: Cursor | null;
}

/** Puerto de persistencia de conversaciones y mensajes. */
export interface MessagingRepository {
  findConversation(id: string): Promise<Conversation | null>;
  /** La conversación de una pareja, sea cual sea el orden. */
  findBetween(firstId: string, secondId: string): Promise<Conversation | null>;
  /** Guarda el mensaje y la conversación actualizada a la vez (o ninguno). */
  saveWithMessage(conversation: Conversation, message: Message): Promise<void>;
  /** Solo cambia el estado de lectura. */
  saveRead(conversation: Conversation): Promise<void>;
  /** Conversaciones de una persona, de la más reciente a la más antigua. */
  pageConversations(userId: string, limit: number, after?: Cursor): Promise<Page<Conversation>>;
  /** En cuántas conversaciones hay algo sin leer. */
  countUnread(userId: string): Promise<number>;
  /** Mensajes de una conversación, del más reciente al más antiguo. */
  pageMessages(conversationId: string, limit: number, after?: Cursor): Promise<Page<Message>>;
  /** A cuántas personas distintas ha enviado `senderId` exactamente este texto desde `since`. */
  countRecipientsOfBody(senderId: string, body: string, since: Date): Promise<number>;
}

export const MESSAGING_REPOSITORY = Symbol('MessagingRepository');
