import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { ModerationApi, type ReportKind, type ReportReason } from './moderation-api.service';

/** Clave de traducción del motivo por el que no se pudo denunciar. */
export function reportErrorKey(error: unknown): string {
  if (!(error instanceof ApiError)) return 'errors.unexpected_error';
  const reason = error.problem?.errors?.[0]?.code ?? error.code;
  const known = [
    'already_reported',
    'cannot_report_own',
    'target_not_found',
    'text_too_long',
    'too_many_requests',
  ];
  return known.includes(reason) ? `moderation.errors.${reason}` : 'errors.unexpected_error';
}

/** Envía denuncias. Devuelve `null` si salió bien o la clave del error si no. */
@Injectable({ providedIn: 'root' })
export class Reporting {
  private readonly api = inject(ModerationApi);

  readonly report = async (
    kind: ReportKind,
    target: string,
    reason: ReportReason,
    details: string | null,
  ): Promise<string | null> => {
    try {
      await firstValueFrom(this.api.report(kind, target, reason, details));
      return null;
    } catch (error) {
      return reportErrorKey(error);
    }
  };
}
