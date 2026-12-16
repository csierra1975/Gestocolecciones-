/*
 * Límites de la identificación por foto de la portada (ADR 065), sin dependencias: el frontend
 * los usa para reducir la foto antes de enviarla.
 */
/** Tamaño máximo de la foto que se envía para identificar (ya reducida en el dispositivo). */
export const COVER_PHOTO_MAX_BYTES = 2 * 1024 * 1024;

/** Lado mayor al que el dispositivo reduce la foto: de sobra para leer el título. */
export const COVER_PHOTO_MAX_SIDE = 1600;

/** Fotos de portada que una persona puede identificar al día, si no se configura otra cosa. */
export const COVER_SCANS_PER_DAY_DEFAULT = 20;
