/** Puerto de hash de contraseñas (Argon2id en producción). */
export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  /** Nunca lanza por un hash mal formado: devuelve `false`. */
  verify(hash: string, plain: string): Promise<boolean>;
}

export const PASSWORD_HASHER = Symbol('PasswordHasher');
