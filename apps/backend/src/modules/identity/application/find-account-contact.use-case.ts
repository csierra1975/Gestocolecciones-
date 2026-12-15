import type { Locale } from '../domain/user.js';
import type { UserRepository } from './ports/user-repository.js';

export interface AccountContact {
  readonly email: string;
  readonly locale: Locale;
}

/**
 * Dónde y en qué idioma escribir a una cuenta. Solo para módulos que envían avisos que la
 * persona ha pedido; solo devuelve cuentas con el email verificado.
 */
export class FindAccountContact {
  constructor(private readonly users: UserRepository) {}

  async execute(query: { userId: string }): Promise<AccountContact | null> {
    const user = await this.users.findById(query.userId);
    if (!user?.emailVerifiedAt) return null;
    return { email: user.email.value, locale: user.locale };
  }
}
