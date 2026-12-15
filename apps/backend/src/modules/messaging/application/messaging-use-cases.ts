import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { RateLimiter } from '../../../shared-kernel/application/ports/rate-limiter.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { Conversation } from '../domain/conversation.js';
import { Message } from '../domain/message.js';
import { countLinks } from '../domain/message-body.js';
import type { Blocks, Directory, PersonRef } from './ports/directory.js';
import type { Cursor, MessagingRepository, Page } from './ports/messaging-repository.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Cuentas con un perfil más reciente que esto se tratan con más cautela (ADR 042). */
export const NEW_ACCOUNT_DAYS = 7;
export const NEW_ACCOUNT_MESSAGES_PER_DAY = 10;
export const ESTABLISHED_MESSAGES_PER_DAY = 100;
export const NEW_ACCOUNT_CONVERSATIONS_PER_DAY = 3;
export const ESTABLISHED_CONVERSATIONS_PER_DAY = 20;
export const MAX_LINKS_PER_MESSAGE = 2;
/** El mismo texto a tantas personas distintas en una hora es spam. */
export const SPAM_RECIPIENTS = 3;

const conversationNotFound = () => new NotFoundError('conversation_not_found');

export interface ConversationView {
  readonly conversation: Conversation;
  readonly other: PersonRef;
}

type SendError =
  ValidationError | NotFoundError | ConflictError | ForbiddenError | TooManyRequestsError;

/** Lo que comparten abrir una conversación y escribir en una existente. */
class MessageSender {
  constructor(
    private readonly repository: MessagingRepository,
    private readonly directory: Directory,
    private readonly blocks: Blocks,
    private readonly limiter: RateLimiter,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /**
   * Valida, aplica los límites y guarda. `existing` es la conversación si ya la hay; si no,
   * se abre una con `recipient`.
   */
  async send(command: {
    sender: PersonRef;
    recipient: PersonRef;
    existing: Conversation | null;
    rawBody: string;
  }): Promise<Result<{ conversation: Conversation; message: Message }, SendError>> {
    // Un bloqueo en cualquier sentido impide escribir, sin decir quién bloqueó a quién.
    if (await this.blocks.areBlocked(command.sender.userId, command.recipient.userId)) {
      return err(new ForbiddenError('message_not_allowed'));
    }
    const now = this.clock.now();
    const conversationId = command.existing?.id ?? this.ids.next();
    const created = Message.create({
      id: this.ids.next(),
      conversationId,
      senderId: command.sender.userId,
      rawBody: command.rawBody,
      now,
    });
    if (!created.ok) {
      return created;
    }
    const message = created.value;
    const isNew = now.getTime() - command.sender.since.getTime() < NEW_ACCOUNT_DAYS * DAY_MS;

    // Detección de spam: enlaces y mismo texto a muchas personas.
    const links = countLinks(message.body);
    if (links > 0 && isNew) {
      return err(new ValidationError([{ path: 'body', code: 'links_not_allowed_yet' }]));
    }
    if (links > MAX_LINKS_PER_MESSAGE) {
      return err(new ValidationError([{ path: 'body', code: 'too_many_links' }]));
    }
    const repeated = await this.repository.countRecipientsOfBody(
      command.sender.userId,
      message.body,
      new Date(now.getTime() - HOUR_MS),
    );
    // Si es una persona nueva, ella sería otra destinataria más.
    if (repeated >= (command.existing ? SPAM_RECIPIENTS : SPAM_RECIPIENTS - 1)) {
      return err(new ForbiddenError('message_flagged_as_spam'));
    }

    // Límites diarios: de mensajes y, además, de conversaciones nuevas.
    const messages = await this.limiter.hit(
      `messages:${command.sender.userId}`,
      isNew ? NEW_ACCOUNT_MESSAGES_PER_DAY : ESTABLISHED_MESSAGES_PER_DAY,
      DAY_MS,
    );
    if (!messages.allowed) {
      return err(new TooManyRequestsError(Math.max(1, Math.ceil(messages.retryAfterMs / 1000))));
    }
    if (!command.existing) {
      const opened = await this.limiter.hit(
        `conversations:${command.sender.userId}`,
        isNew ? NEW_ACCOUNT_CONVERSATIONS_PER_DAY : ESTABLISHED_CONVERSATIONS_PER_DAY,
        DAY_MS,
      );
      if (!opened.allowed) {
        return err(new TooManyRequestsError(Math.max(1, Math.ceil(opened.retryAfterMs / 1000))));
      }
    }

    const conversation = command.existing
      ? command.existing.withMessage(command.sender.userId, message.body, now)
      : Conversation.open({
          id: conversationId,
          firstId: command.sender.userId,
          secondId: command.recipient.userId,
          body: message.body,
          now,
        });
    await this.repository.saveWithMessage(conversation, message);
    return ok({ conversation, message });
  }

  async sender(userId: string): Promise<Result<PersonRef, ConflictError>> {
    const [person] = await this.directory.find([userId]);
    return person ? ok(person) : err(new ConflictError('profile_required'));
  }
}

/** Abre una conversación (o reutiliza la que ya hay) y envía el primer mensaje. */
export class StartConversation {
  private readonly sender: MessageSender;

  constructor(
    private readonly repository: MessagingRepository,
    private readonly directory: Directory,
    blocks: Blocks,
    limiter: RateLimiter,
    ids: IdGenerator,
    clock: Clock,
  ) {
    this.sender = new MessageSender(repository, directory, blocks, limiter, ids, clock);
  }

  async execute(command: {
    userId: string;
    handle: string;
    body: string;
  }): Promise<Result<{ view: ConversationView; message: Message }, SendError>> {
    const sender = await this.sender.sender(command.userId);
    if (!sender.ok) {
      return sender;
    }
    const recipient = await this.directory.findByHandle(command.handle);
    if (!recipient) {
      return err(new NotFoundError('recipient_not_found'));
    }
    if (recipient.userId === command.userId) {
      return err(new ValidationError([{ path: 'handle', code: 'cannot_message_self' }]));
    }
    const existing = await this.repository.findBetween(command.userId, recipient.userId);
    const sent = await this.sender.send({
      sender: sender.value,
      recipient,
      existing,
      rawBody: command.body,
    });
    if (!sent.ok) {
      return sent;
    }
    return ok({
      view: { conversation: sent.value.conversation, other: recipient },
      message: sent.value.message,
    });
  }
}

/** Escribe en una conversación en la que ya participa. */
export class SendMessage {
  private readonly sender: MessageSender;

  constructor(
    private readonly repository: MessagingRepository,
    private readonly directory: Directory,
    blocks: Blocks,
    limiter: RateLimiter,
    ids: IdGenerator,
    clock: Clock,
  ) {
    this.sender = new MessageSender(repository, directory, blocks, limiter, ids, clock);
  }

  async execute(command: {
    userId: string;
    conversationId: string;
    body: string;
  }): Promise<Result<Message, SendError>> {
    const conversation = await this.repository.findConversation(command.conversationId);
    // Una conversación ajena no se distingue de una que no existe.
    if (!conversation?.includes(command.userId)) {
      return err(conversationNotFound());
    }
    const sender = await this.sender.sender(command.userId);
    if (!sender.ok) {
      return sender;
    }
    const [recipient] = await this.directory.find([conversation.otherThan(command.userId)]);
    if (!recipient) {
      // La otra persona borró su perfil: no hay a quién escribir.
      return err(new ConflictError('recipient_unavailable'));
    }
    const sent = await this.sender.send({
      sender: sender.value,
      recipient,
      existing: conversation,
      rawBody: command.body,
    });
    return sent.ok ? ok(sent.value.message) : sent;
  }
}

export interface ConversationViewPage {
  readonly views: readonly ConversationView[];
  readonly next: Cursor | null;
  readonly unread: number;
}

/** Conversaciones de una persona; las de quien ya no tiene perfil no salen. */
export class ListConversations {
  constructor(
    private readonly repository: MessagingRepository,
    private readonly directory: Directory,
  ) {}

  async execute(query: {
    userId: string;
    limit: number;
    after?: Cursor;
  }): Promise<ConversationViewPage> {
    const [page, unread] = await Promise.all([
      this.repository.pageConversations(query.userId, query.limit, query.after),
      this.repository.countUnread(query.userId),
    ]);
    const people = await this.directory.find(page.items.map((c) => c.otherThan(query.userId)));
    const byId = new Map(people.map((person) => [person.userId, person]));
    const views = page.items.flatMap((conversation) => {
      const other = byId.get(conversation.otherThan(query.userId));
      return other ? [{ conversation, other }] : [];
    });
    return { views, next: page.next, unread };
  }
}

/** Mensajes de una conversación propia, del más reciente al más antiguo. */
export class ListMessages {
  constructor(private readonly repository: MessagingRepository) {}

  async execute(query: {
    userId: string;
    conversationId: string;
    limit: number;
    after?: Cursor;
  }): Promise<Result<Page<Message>, NotFoundError>> {
    const conversation = await this.repository.findConversation(query.conversationId);
    if (!conversation?.includes(query.userId)) {
      return err(conversationNotFound());
    }
    return ok(await this.repository.pageMessages(query.conversationId, query.limit, query.after));
  }
}

/** Marca como leída una conversación propia. Repetirlo es inocuo. */
export class MarkConversationRead {
  constructor(
    private readonly repository: MessagingRepository,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    userId: string;
    conversationId: string;
  }): Promise<Result<void, NotFoundError>> {
    const conversation = await this.repository.findConversation(command.conversationId);
    if (!conversation?.includes(command.userId)) {
      return err(conversationNotFound());
    }
    if (conversation.isUnreadFor(command.userId)) {
      await this.repository.saveRead(conversation.markRead(command.userId, this.clock.now()));
    }
    return ok(undefined);
  }
}
