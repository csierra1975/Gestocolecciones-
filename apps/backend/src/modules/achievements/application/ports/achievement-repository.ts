import type { AchievementCode } from '@gestocolecciones/contracts';
import type { Achievement } from '../../domain/achievement.js';

export interface AchievementRepository {
  /** Guarda el logro si la persona no lo tenía. Devuelve si lo ha concedido ahora. */
  grant(achievement: Achievement): Promise<boolean>;
  /** Los logros conseguidos por una persona, del más antiguo al más reciente. */
  listByUser(userId: string): Promise<Achievement[]>;
  find(userId: string, code: AchievementCode): Promise<Achievement | null>;
  /** Cambia si se ve en el perfil (el logro debe existir). */
  save(achievement: Achievement): Promise<void>;
}

export const ACHIEVEMENT_REPOSITORY = Symbol('AchievementRepository');
