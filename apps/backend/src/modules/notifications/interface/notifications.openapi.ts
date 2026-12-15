import {
  listNotificationsQuerySchema,
  notificationPageSchema,
  notificationPreferencesSchema,
  updateNotificationPreferencesRequestSchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Notifications';

/** Contrato OpenAPI de las notificaciones. */
export const NOTIFICATIONS_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/me/notifications',
    operationId: 'listNotifications',
    tag,
    summary:
      'Avisos de la persona autenticada, del más reciente al más antiguo, con el total sin leer',
    auth: 'bearer',
    query: listNotificationsQuerySchema,
    responses: {
      200: {
        description: 'Avisos',
        body: { name: 'NotificationPage', schema: notificationPageSchema },
      },
    },
    errors: [400, 401],
  },
  {
    method: 'get',
    path: '/me/notifications/stream',
    operationId: 'streamNotifications',
    tag,
    summary:
      'Flujo SSE de avisos nuevos (evento `notification` con `{ notification, unread }`); latido cada 25 s y vence a los 10 minutos',
    auth: 'bearer',
    responses: {
      200: { description: 'Flujo de eventos', binaryContentType: 'text/event-stream' },
    },
    errors: [401],
  },
  {
    method: 'post',
    path: '/me/notifications/read',
    operationId: 'markAllNotificationsRead',
    tag,
    summary: 'Marca como leídos todos los avisos',
    auth: 'bearer',
    responses: { 204: { description: 'Avisos leídos' } },
    errors: [401],
  },
  {
    method: 'put',
    path: '/me/notifications/{id}/read',
    operationId: 'markNotificationRead',
    tag,
    summary: 'Marca un aviso como leído (idempotente)',
    auth: 'bearer',
    responses: { 204: { description: 'Aviso leído' } },
    errors: [401, 404],
  },
  {
    method: 'get',
    path: '/me/notification-preferences',
    operationId: 'getNotificationPreferences',
    tag,
    summary: 'Qué avisos me llegan además por correo (por defecto, ninguno)',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Preferencias',
        body: { name: 'NotificationPreferences', schema: notificationPreferencesSchema },
      },
    },
    errors: [401],
  },
  {
    method: 'put',
    path: '/me/notification-preferences',
    operationId: 'updateNotificationPreferences',
    tag,
    summary: 'Sustituye mis preferencias de correo',
    auth: 'bearer',
    requestBody: {
      name: 'UpdateNotificationPreferencesRequest',
      schema: updateNotificationPreferencesRequestSchema,
    },
    responses: {
      200: {
        description: 'Preferencias guardadas',
        body: { name: 'NotificationPreferences', schema: notificationPreferencesSchema },
      },
    },
    errors: [400, 401],
  },
];
