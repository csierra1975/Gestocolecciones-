import type { Locale } from '../../identity/index.js';
import type { EmailableNotificationType } from '../domain/notification.js';

export interface NotificationEmailContent {
  readonly subject: string;
  readonly text: string;
}

interface Links {
  readonly notifications: string;
  readonly preferences: string;
}

type Template = (handle: string, links: Links) => NotificationEmailContent;

/**
 * Plantillas de los correos de avisos, solo texto. Solo llevan el alias de quien provoca el
 * aviso (nunca su nombre visible, para no meter saltos de línea en cabeceras ni en el cuerpo).
 */
export const NOTIFICATION_EMAIL_TEMPLATES: Record<
  Locale,
  Record<EmailableNotificationType, Template>
> = {
  es: {
    new_follower: (handle, links) => ({
      subject: `@${handle} te sigue en Gestocolecciones`,
      text: `@${handle} ha empezado a seguirte.\n\nVer tus avisos: ${links.notifications}\n\nRecibes este correo porque lo activaste en tus preferencias. Puedes desactivarlo aquí: ${links.preferences}\n`,
    }),
    new_comment: (handle, links) => ({
      subject: `@${handle} ha comentado en Gestocolecciones`,
      text: `@${handle} ha comentado en una de tus colecciones o ítems.\n\nVer tus avisos: ${links.notifications}\n\nRecibes este correo porque lo activaste en tus preferencias. Puedes desactivarlo aquí: ${links.preferences}\n`,
    }),
  },
  en: {
    new_follower: (handle, links) => ({
      subject: `@${handle} follows you on Gestocolecciones`,
      text: `@${handle} started following you.\n\nSee your notifications: ${links.notifications}\n\nYou get this email because you turned it on in your preferences. You can turn it off here: ${links.preferences}\n`,
    }),
    new_comment: (handle, links) => ({
      subject: `@${handle} commented on Gestocolecciones`,
      text: `@${handle} commented on one of your collections or items.\n\nSee your notifications: ${links.notifications}\n\nYou get this email because you turned it on in your preferences. You can turn it off here: ${links.preferences}\n`,
    }),
  },
};
