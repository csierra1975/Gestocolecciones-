/*
 * Límites de las fotos, sin dependencias: el frontend los usa en pantallas que se cargan
 * bajo demanda y no deben arrastrar Zod.
 */
/** Tamaño máximo de una foto subida (antes de reprocesarla). */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/**
 * Lado mayor de una foto guardada: el dispositivo la reduce antes de subirla y el servidor lo
 * vuelve a asegurar (ADR 093).
 */
export const PHOTO_MAX_SIDE = 1600;

/** Tipos que se aceptan, comprobados por su firma (magic bytes), no por la extensión. */
export const PHOTO_ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** Fotos como mucho por ítem. */
export const MAX_PHOTOS_PER_ITEM = 12;
