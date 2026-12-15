import type { ExportJob as ExportJobDto } from '@gestocolecciones/contracts';
import type { ExportJob } from '../domain/export-job.js';

export function toExportJobDto(job: ExportJob): ExportJobDto {
  const props = job.toProps();
  return {
    id: props.id,
    collectionId: props.collectionId,
    format: props.format,
    status: props.status,
    fileName: props.fileName,
    itemCount: props.itemCount,
    createdAt: props.createdAt.toISOString(),
    completedAt: props.completedAt?.toISOString() ?? null,
    expiresAt: props.expiresAt?.toISOString() ?? null,
  };
}
