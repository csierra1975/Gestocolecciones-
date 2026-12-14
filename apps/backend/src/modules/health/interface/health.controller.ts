import { Controller, Get, Inject, Res } from '@nestjs/common';
import type { HealthReport, Liveness } from '@gestocolecciones/contracts';
import type { FastifyReply } from 'fastify';
import { Public } from '../../../shared-kernel/interface/http/auth-context.js';
import { CheckReadiness } from '../application/check-readiness.use-case.js';
import { GetLiveness } from '../application/get-liveness.use-case.js';
import type { ReadinessReport } from '../domain/readiness-report.js';

/** Adaptador HTTP: sin lógica, solo traduce casos de uso a respuestas. */
@Public()
@Controller('health')
export class HealthController {
  constructor(
    @Inject(GetLiveness) private readonly getLiveness: GetLiveness,
    @Inject(CheckReadiness) private readonly checkReadiness: CheckReadiness,
  ) {}

  /** Liveness: el proceso responde. */
  @Get()
  live(): Liveness {
    return this.getLiveness.execute();
  }

  /** Readiness: las dependencias responden. 503 si alguna falla. */
  @Get('ready')
  async ready(@Res({ passthrough: true }) reply: FastifyReply): Promise<HealthReport> {
    const report = await this.checkReadiness.execute();
    void reply.status(report.isReady ? 200 : 503);
    return toHealthReportDto(report);
  }
}

export function toHealthReportDto(report: ReadinessReport): HealthReport {
  return {
    status: report.status,
    checkedAt: report.checkedAt.toISOString(),
    components: report.components.map(({ name, status, latencyMs }) => ({
      name,
      status,
      latencyMs,
    })),
  };
}
