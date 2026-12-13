export interface OpaqueToken {
  /** Valor en claro: se entrega al usuario y nunca se guarda. */
  readonly token: string;
  /** Hash que se guarda y con el que se busca. */
  readonly hash: string;
}

/** Genera tokens aleatorios opacos y calcula su hash (verificación, reset, refresh). */
export interface OpaqueTokenGenerator {
  generate(): OpaqueToken;
  hash(token: string): string;
}

export const OPAQUE_TOKEN_GENERATOR = Symbol('OpaqueTokenGenerator');
