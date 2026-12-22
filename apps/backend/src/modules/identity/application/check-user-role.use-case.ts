import { roleSatisfies } from '../domain/user.js';
import type { UserRepository } from './ports/user-repository.js';

/**
 * Comprueba en la base de datos que la cuenta sigue activa y tiene uno de los roles pedidos.
 * Lo usa el guard de roles: el rol del token puede haberse quedado viejo (ADR 055).
 */
export class CheckUserRole {
  constructor(private readonly users: UserRepository) {}

  async execute(query: { userId: string; roles: readonly string[] }): Promise<boolean> {
    const user = await this.users.findById(query.userId);
    return user?.isActive === true && roleSatisfies(user.role, query.roles);
  }
}
