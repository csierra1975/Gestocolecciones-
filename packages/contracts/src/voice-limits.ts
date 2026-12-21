/*
 * Límites del alta por voz (ADR 071), sin dependencias: el frontend los usa para cortar la
 * grabación antes de enviarla.
 */
/** Duración máxima de una grabación: de sobra para decir un juego con sus detalles. */
export const VOICE_NOTE_MAX_SECONDS = 30;

/** Tamaño máximo de la grabación que se envía (30 s de Opus o AAC caben con holgura). */
export const VOICE_NOTE_MAX_BYTES = 1024 * 1024;

/** Grabaciones que una persona puede transcribir al día, si no se configura otra cosa. */
export const VOICE_NOTES_PER_DAY_DEFAULT = 30;

/** Tipos de audio que se aceptan; el real lo decide la firma del fichero. */
export const VOICE_NOTE_ACCEPTED_TYPES = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
] as const;
