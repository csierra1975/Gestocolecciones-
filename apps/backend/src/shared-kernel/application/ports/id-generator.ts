/** Puerto generador de identificadores (UUID v7 en producción). */
export interface IdGenerator {
  next(): string;
}

export const ID_GENERATOR = Symbol('IdGenerator');
