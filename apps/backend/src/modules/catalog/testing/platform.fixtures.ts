import type { Platform } from '../domain/platform.js';

/** Plataformas del seed que usan los tests (mismos ids que la migración). */
export const PS2: Platform = {
  id: '01940000-0000-7000-8000-000000000202',
  slug: 'ps2',
  name: 'PlayStation 2',
  manufacturer: 'Sony',
  generation: 6,
  platformType: 'console',
};

export const SWITCH: Platform = {
  id: '01940000-0000-7000-8000-000000000307',
  slug: 'switch',
  name: 'Nintendo Switch',
  manufacturer: 'Nintendo',
  generation: 8,
  platformType: 'hybrid',
};

export const GAME_BOY: Platform = {
  id: '01940000-0000-7000-8000-000000000309',
  slug: 'gb',
  name: 'Game Boy',
  manufacturer: 'Nintendo',
  generation: 4,
  platformType: 'handheld',
};
