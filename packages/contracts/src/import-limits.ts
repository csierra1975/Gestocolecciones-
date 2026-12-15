/*
 * Límites de la importación, sin dependencias: el frontend los usa en pantallas que se
 * cargan bajo demanda y no deben arrastrar Zod al bundle inicial.
 */

/** Tamaño máximo del fichero CSV que se sube. */
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

/** Filas de datos como mucho por importación (sin contar la cabecera). */
export const IMPORT_MAX_ROWS = 5000;

/** Horas durante las que se puede deshacer una importación terminada. */
export const IMPORT_UNDO_HOURS = 24;

/** Candidatos como mucho que se ofrecen por fila en la revisión. */
export const IMPORT_MAX_CANDIDATES = 5;

/** Horas durante las que se puede descargar una exportación terminada. */
export const EXPORT_DOWNLOAD_HOURS = 24;
