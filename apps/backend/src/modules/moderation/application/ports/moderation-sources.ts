import type { ReportKind } from '@gestocolecciones/contracts';
import type { ReportContext } from '../../domain/report.js';

/** Algo que se puede denunciar, tal como está ahora. */
export interface ReportableTarget {
  /** Responsable de lo denunciado. */
  readonly ownerId: string;
  /** Texto que identifica lo denunciado (el comentario, el nombre...). */
  readonly label: string;
  readonly context: ReportContext;
}

/** Lo que moderation necesita saber de otros módulos. */
export interface ReportTargets {
  /** `null` si no existe o ya no es público. */
  find(kind: ReportKind, target: string): Promise<ReportableTarget | null>;
}

/** Retira un comentario denunciado (lo hace `social`). */
export interface CommentRemover {
  remove(commentId: string, moderator: { userId: string; role: string }): Promise<void>;
}

export interface PersonRef {
  readonly userId: string;
  readonly handle: string;
  readonly displayName: string | null;
}

/** Perfiles públicos (lo sabe `profiles`). */
export interface People {
  findByHandle(handle: string): Promise<PersonRef | null>;
  find(userIds: readonly string[]): Promise<PersonRef[]>;
}

/** Seguimientos de profiles: al bloquear se cortan en los dos sentidos (ADR 057). */
export interface Follows {
  sever(firstId: string, secondId: string): Promise<void>;
}

export const REPORT_TARGETS = Symbol('ReportTargets');
export const COMMENT_REMOVER = Symbol('CommentRemover');
export const PEOPLE = Symbol('People');
export const FOLLOWS = Symbol('Follows');
