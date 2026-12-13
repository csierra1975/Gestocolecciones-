/** Puerto de reloj: se inyecta para que los tests sean deterministas. */
export interface Clock {
  now(): Date;
}

export const CLOCK = Symbol('Clock');
