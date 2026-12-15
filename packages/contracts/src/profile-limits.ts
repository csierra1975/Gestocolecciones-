/*
 * Límites del perfil público, sin dependencias: el frontend los usa en formularios que se
 * cargan bajo demanda y no deben arrastrar Zod al bundle inicial.
 */

/** Alias: minúsculas, números y guion bajo; empieza por letra. */
export const HANDLE_MIN_LENGTH = 3;
export const HANDLE_MAX_LENGTH = 30;
export const HANDLE_PATTERN = '^[a-z][a-z0-9_]*$';

export const DISPLAY_NAME_MAX_LENGTH = 50;
export const BIO_MAX_LENGTH = 500;
