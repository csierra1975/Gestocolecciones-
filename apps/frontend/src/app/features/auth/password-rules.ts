/**
 * Longitud de la contraseña (ADR 009). El backend es quien decide (cuenta puntos de código y
 * comprueba filtraciones); aquí solo se adelanta el aviso para no esperar a la respuesta.
 */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;
