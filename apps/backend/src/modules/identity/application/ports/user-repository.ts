import type { Email } from '../../domain/email.js';
import type { User } from '../../domain/user.js';

/** Puerto de persistencia de usuarios. */
export interface UserRepository {
  findById(id: string): Promise<User | null>;
  /** Búsqueda insensible a mayúsculas. */
  findByEmail(email: Email): Promise<User | null>;
  /**
   * Inserta una cuenta nueva o, si ya existe, escribe solo los cambios pendientes del agregado
   * (`pullChanges`), para no pisar cambios simultáneos en otros datos. Devuelve `false` si el
   * email ya pertenece a otra cuenta.
   */
  save(user: User): Promise<boolean>;
}

export const USER_REPOSITORY = Symbol('UserRepository');
