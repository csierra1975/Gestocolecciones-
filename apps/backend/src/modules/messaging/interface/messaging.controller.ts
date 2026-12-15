import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  listConversationsQuerySchema,
  listMessagesQuerySchema,
  sendMessageRequestSchema,
  startConversationRequestSchema,
  type Conversation as ConversationDto,
  type ConversationPage,
  type Message as MessageDto,
  type MessagePage,
  type SendMessageRequest,
  type StartConversationRequest,
  type StartConversationResponse,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import {
  ListConversations,
  ListMessages,
  MarkConversationRead,
  SendMessage,
  StartConversation,
  type ConversationView,
} from '../application/messaging-use-cases.js';
import type { Message } from '../domain/message.js';
import { decodeCursor, encodeCursor } from './messaging-cursor.js';

const conversationIdPipe = new UuidParamPipe('conversation_not_found');
const listConversationsPipe = new ZodValidationPipe(listConversationsQuerySchema);
const listMessagesPipe = new ZodValidationPipe(listMessagesQuerySchema);
const startPipe = new ZodValidationPipe(startConversationRequestSchema);
const sendPipe = new ZodValidationPipe(sendMessageRequestSchema);

const toMessageDto = (message: Message, userId: string): MessageDto => {
  const p = message.toProps();
  return {
    id: p.id,
    conversationId: p.conversationId,
    mine: p.senderId === userId,
    body: p.body,
    createdAt: p.createdAt.toISOString(),
  };
};

const toConversationDto = (view: ConversationView, userId: string): ConversationDto => {
  const p = view.conversation.toProps();
  return {
    id: p.id,
    with: { handle: view.other.handle, displayName: view.other.displayName },
    lastMessage: {
      preview: p.lastPreview,
      mine: p.lastSenderId === userId,
      createdAt: p.lastMessageAt.toISOString(),
    },
    unread: view.conversation.isUnreadFor(userId),
    updatedAt: p.lastMessageAt.toISOString(),
  };
};

/** Mensajes privados entre dos personas. Todo es de la persona autenticada. */
@Controller('me/conversations')
export class MessagingController {
  constructor(
    @Inject(StartConversation) private readonly start: StartConversation,
    @Inject(SendMessage) private readonly send: SendMessage,
    @Inject(ListConversations) private readonly listConversations: ListConversations,
    @Inject(ListMessages) private readonly listMessages: ListMessages,
    @Inject(MarkConversationRead) private readonly markRead: MarkConversationRead,
  ) {}

  @Get()
  async conversations(
    @CurrentUser() user: AuthenticatedUser,
    @Query(listConversationsPipe) query: ReturnType<typeof listConversationsQuerySchema.parse>,
  ): Promise<ConversationPage> {
    const page = await this.listConversations.execute({
      userId: user.userId,
      limit: query.limit,
      ...(query.cursor ? { after: decodeCursor(query.cursor) } : {}),
    });
    return {
      items: page.views.map((view) => toConversationDto(view, user.userId)),
      nextCursor: page.next ? encodeCursor(page.next) : null,
      unread: page.unread,
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async open(
    @CurrentUser() user: AuthenticatedUser,
    @Body(startPipe) body: StartConversationRequest,
  ): Promise<StartConversationResponse> {
    const { view, message } = unwrapOrThrow(
      await this.start.execute({ userId: user.userId, handle: body.handle, body: body.body }),
    );
    return {
      conversation: toConversationDto(view, user.userId),
      message: toMessageDto(message, user.userId),
    };
  }

  @Get(':id/messages')
  async messages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', conversationIdPipe) id: string,
    @Query(listMessagesPipe) query: ReturnType<typeof listMessagesQuerySchema.parse>,
  ): Promise<MessagePage> {
    const page = unwrapOrThrow(
      await this.listMessages.execute({
        userId: user.userId,
        conversationId: id,
        limit: query.limit,
        ...(query.cursor ? { after: decodeCursor(query.cursor) } : {}),
      }),
    );
    return {
      items: page.items.map((message) => toMessageDto(message, user.userId)),
      nextCursor: page.next ? encodeCursor(page.next) : null,
    };
  }

  @Post(':id/messages')
  @HttpCode(HttpStatus.CREATED)
  async reply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', conversationIdPipe) id: string,
    @Body(sendPipe) body: SendMessageRequest,
  ): Promise<MessageDto> {
    const message = unwrapOrThrow(
      await this.send.execute({ userId: user.userId, conversationId: id, body: body.body }),
    );
    return toMessageDto(message, user.userId);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  async read(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', conversationIdPipe) id: string,
  ): Promise<void> {
    unwrapOrThrow(await this.markRead.execute({ userId: user.userId, conversationId: id }));
  }
}
