import * as z from 'zod';
import { profileSummarySchema } from './profiles.js';

export const MESSAGE_MAX_LENGTH = 2000;

/** Cuánto del último mensaje se enseña en la lista de conversaciones. */
export const MESSAGE_PREVIEW_LENGTH = 140;

/** POST /me/conversations: abre (o reutiliza) la conversación con una persona y envía el primer mensaje. */
export const startConversationRequestSchema = z.strictObject({
  handle: z.string().min(1).max(64),
  body: z.string().max(MESSAGE_MAX_LENGTH * 2),
});
export type StartConversationRequest = z.infer<typeof startConversationRequestSchema>;

/** POST /me/conversations/{id}/messages. Texto plano: se sanea en el servidor. */
export const sendMessageRequestSchema = z.strictObject({
  body: z.string().max(MESSAGE_MAX_LENGTH * 2),
});
export type SendMessageRequest = z.infer<typeof sendMessageRequestSchema>;

export const messageSchema = z.object({
  id: z.uuid(),
  conversationId: z.uuid(),
  /** Si lo escribió quien consulta; nunca se expone el id de la otra persona. */
  mine: z.boolean(),
  body: z.string(),
  createdAt: z.iso.datetime(),
});
export type Message = z.infer<typeof messageSchema>;

export const conversationSchema = z.object({
  id: z.uuid(),
  with: profileSummarySchema,
  lastMessage: z.object({
    preview: z.string(),
    mine: z.boolean(),
    createdAt: z.iso.datetime(),
  }),
  unread: z.boolean(),
  updatedAt: z.iso.datetime(),
});
export type Conversation = z.infer<typeof conversationSchema>;

export const listConversationsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(500).optional(),
});
export type ListConversationsQuery = z.input<typeof listConversationsQuerySchema>;

/** Conversaciones de la más reciente a la más antigua, con el total de las que tienen algo sin leer. */
export const conversationPageSchema = z.object({
  items: z.array(conversationSchema),
  nextCursor: z.string().nullable(),
  unread: z.number().int(),
});
export type ConversationPage = z.infer<typeof conversationPageSchema>;

export const listMessagesQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().max(500).optional(),
});
export type ListMessagesQuery = z.input<typeof listMessagesQuerySchema>;

/** Mensajes del más reciente al más antiguo. */
export const messagePageSchema = z.object({
  items: z.array(messageSchema),
  nextCursor: z.string().nullable(),
});
export type MessagePage = z.infer<typeof messagePageSchema>;

export const startConversationResponseSchema = z.object({
  conversation: conversationSchema,
  message: messageSchema,
});
export type StartConversationResponse = z.infer<typeof startConversationResponseSchema>;
