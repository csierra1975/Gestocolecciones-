import { ConflictError, NotFoundError } from '../../../shared-kernel/domain/domain-error.js';

export type ExportFormatName = 'csv' | 'json';
export type ExportStatus = 'preparing' | 'ready' | 'failed';

/** Tiempo durante el que se puede descargar una exportación terminada. */
export const EXPORT_DOWNLOAD_MS = 24 * 60 * 60 * 1000;

export interface ExportJobProps {
  readonly id: string;
  readonly collectionId: string;
  readonly ownerId: string;
  readonly format: ExportFormatName;
  readonly status: ExportStatus;
  readonly fileName: string | null;
  readonly itemCount: number | null;
  readonly createdAt: Date;
  readonly completedAt: Date | null;
  readonly expiresAt: Date | null;
}

export const exportNotFound = (): NotFoundError => new NotFoundError('export_not_found');
export const exportNotReady = (): ConflictError => new ConflictError('export_not_ready');

/**
 * Exportación de una colección (agregado): se prepara en segundo plano y el fichero se puede
 * descargar durante 24 horas; después se borra.
 */
export class ExportJob {
  private constructor(private props: ExportJobProps) {}

  static start(input: {
    id: string;
    collectionId: string;
    ownerId: string;
    format: ExportFormatName;
    now: Date;
  }): ExportJob {
    const { now, ...fields } = input;
    return new ExportJob({
      ...fields,
      status: 'preparing',
      fileName: null,
      itemCount: null,
      createdAt: now,
      completedAt: null,
      expiresAt: null,
    });
  }

  static restore(props: ExportJobProps): ExportJob {
    return new ExportJob({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get collectionId(): string {
    return this.props.collectionId;
  }
  get ownerId(): string {
    return this.props.ownerId;
  }
  get format(): ExportFormatName {
    return this.props.format;
  }
  get status(): ExportStatus {
    return this.props.status;
  }
  get fileName(): string | null {
    return this.props.fileName;
  }

  /** Deja el fichero listo para descargar hasta dentro de 24 horas. */
  complete(input: { fileName: string; itemCount: number; now: Date }): void {
    this.props = {
      ...this.props,
      status: 'ready',
      fileName: input.fileName,
      itemCount: input.itemCount,
      completedAt: input.now,
      expiresAt: new Date(input.now.getTime() + EXPORT_DOWNLOAD_MS),
    };
  }

  fail(now: Date): void {
    this.props = { ...this.props, status: 'failed', completedAt: now };
  }

  /** Se puede descargar: está listo y no ha caducado. */
  isDownloadable(now: Date): boolean {
    return (
      this.props.status === 'ready' &&
      this.props.expiresAt !== null &&
      now.getTime() < this.props.expiresAt.getTime()
    );
  }

  isExpired(now: Date): boolean {
    return this.props.expiresAt !== null && now.getTime() >= this.props.expiresAt.getTime();
  }

  toProps(): ExportJobProps {
    return { ...this.props };
  }
}
