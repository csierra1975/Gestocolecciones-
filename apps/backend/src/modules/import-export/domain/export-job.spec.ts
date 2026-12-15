import { EXPORT_DOWNLOAD_MS, ExportJob } from './export-job.js';

const NOW = new Date('2026-03-01T10:00:00.000Z');
const later = (ms: number) => new Date(NOW.getTime() + ms);

describe('ExportJob', () => {
  const start = () =>
    ExportJob.start({
      id: 'e1',
      collectionId: 'c1',
      ownerId: 'u1',
      format: 'json',
      now: NOW,
    });

  it('empieza preparándose y no se puede descargar', () => {
    const job = start();
    expect(job.status).toBe('preparing');
    expect(job.isDownloadable(NOW)).toBe(false);
    expect(job.isExpired(later(EXPORT_DOWNLOAD_MS * 2))).toBe(false);
  });

  it('lista, se descarga durante 24 horas y luego caduca', () => {
    const job = start();
    job.complete({ fileName: 'juegos.json', itemCount: 3, now: NOW });
    expect(job.toProps()).toMatchObject({
      status: 'ready',
      fileName: 'juegos.json',
      itemCount: 3,
      completedAt: NOW,
      expiresAt: later(EXPORT_DOWNLOAD_MS),
    });
    expect(job.isDownloadable(later(EXPORT_DOWNLOAD_MS - 1))).toBe(true);
    expect(job.isDownloadable(later(EXPORT_DOWNLOAD_MS))).toBe(false);
    expect(job.isExpired(later(EXPORT_DOWNLOAD_MS))).toBe(true);
  });

  it('si falla, queda fallida', () => {
    const job = start();
    job.fail(NOW);
    expect(job.status).toBe('failed');
    expect(job.isDownloadable(NOW)).toBe(false);
  });
});
