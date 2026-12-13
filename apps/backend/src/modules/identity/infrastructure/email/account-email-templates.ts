import type { Locale } from '../../domain/user.js';

export interface AccountEmailContent {
  readonly subject: string;
  readonly text: string;
}

interface Templates {
  emailVerification(link: string): AccountEmailContent;
  alreadyRegistered(loginLink: string, resetLink: string): AccountEmailContent;
}

/** Plantillas de los emails de cuenta por idioma (texto plano, sin HTML que sanear). */
export const ACCOUNT_EMAIL_TEMPLATES: Record<Locale, Templates> = {
  es: {
    emailVerification: (link) => ({
      subject: 'Confirma tu email en Gestocolecciones',
      text: [
        'Hola:',
        '',
        'Para activar tu cuenta, confirma tu email con este enlace (caduca en 24 horas):',
        link,
        '',
        'Si no has creado una cuenta, ignora este mensaje.',
      ].join('\n'),
    }),
    alreadyRegistered: (loginLink, resetLink) => ({
      subject: 'Ya tienes una cuenta en Gestocolecciones',
      text: [
        'Hola:',
        '',
        'Alguien ha intentado crear una cuenta con este email, pero ya tienes una.',
        `Puedes entrar en ${loginLink} o, si no recuerdas la contraseña, restablecerla en ${resetLink}.`,
        '',
        'Si no has sido tú, ignora este mensaje: tu cuenta no ha cambiado.',
      ].join('\n'),
    }),
  },
  en: {
    emailVerification: (link) => ({
      subject: 'Confirm your email on Gestocolecciones',
      text: [
        'Hi,',
        '',
        'To activate your account, confirm your email with this link (it expires in 24 hours):',
        link,
        '',
        "If you didn't create an account, ignore this message.",
      ].join('\n'),
    }),
    alreadyRegistered: (loginLink, resetLink) => ({
      subject: 'You already have a Gestocolecciones account',
      text: [
        'Hi,',
        '',
        'Someone tried to create an account with this email, but you already have one.',
        `You can sign in at ${loginLink} or, if you forgot your password, reset it at ${resetLink}.`,
        '',
        "If it wasn't you, ignore this message: your account hasn't changed.",
      ].join('\n'),
    }),
  },
};
