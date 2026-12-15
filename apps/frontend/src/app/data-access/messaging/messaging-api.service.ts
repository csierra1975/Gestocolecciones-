import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { ConversationPage } from '../api/generated/models/conversation-page';
import type { Message } from '../api/generated/models/message';
import type { MessagePage } from '../api/generated/models/message-page';
import type { StartConversationResponse } from '../api/generated/models/start-conversation-response';
import { MessagingService } from '../api/generated/services/messaging.service';

export type { ConversationPage, Message, MessagePage, StartConversationResponse };
export type Conversation = ConversationPage['items'][number];
export const CONVERSATIONS_PAGE_SIZE = 20;
export const MESSAGES_PAGE_SIZE = 30;
export const MESSAGE_MAX_LENGTH = 2000;

/** Mensajes privados sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class MessagingApi {
  private readonly messaging = inject(MessagingService);

  conversations(cursor?: string): Observable<ConversationPage> {
    return this.messaging.listConversations({
      limit: CONVERSATIONS_PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });
  }

  start(handle: string, body: string): Observable<StartConversationResponse> {
    return this.messaging.startConversation({ body: { handle, body } });
  }

  messages(id: string, cursor?: string): Observable<MessagePage> {
    return this.messaging.listMessages({
      id,
      limit: MESSAGES_PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });
  }

  send(id: string, body: string): Observable<Message> {
    return this.messaging.sendMessage({ id, body: { body } });
  }

  markRead(id: string): Observable<void> {
    return this.messaging.markConversationRead({ id });
  }
}
