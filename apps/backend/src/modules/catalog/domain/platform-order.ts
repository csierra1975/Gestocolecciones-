import type { Platform } from './platform.js';

/** Orden del catálogo: fabricante, generación (sin generación al final) y nombre. */
export function comparePlatforms(a: Platform, b: Platform): number {
  return (
    a.manufacturer.localeCompare(b.manufacturer) ||
    (a.generation ?? Number.MAX_SAFE_INTEGER) - (b.generation ?? Number.MAX_SAFE_INTEGER) ||
    a.name.localeCompare(b.name)
  );
}
