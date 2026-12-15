import type { BarcodeIndex } from '../application/ports/barcode-index.js';
import type { ImportJobRepository } from '../application/ports/import-job-repository.js';
import { ImportJob } from '../domain/import-job.js';
import { newRow } from '../domain/import-row.js';
import { PS2_ID, TARGET_COLLECTION, TARGET_OWNER } from './fake-import-target.js';

export const CONTRACT_JOB_ID = '00000000-0000-7000-8000-0000000d0001';
const BOB = '00000000-0000-7000-8000-000000000002';
const NOW = new Date('2026-03-01T10:00:00.000Z');

export interface ImportRepositoriesFixture {
  readonly jobs: ImportJobRepository;
  readonly barcodes: BarcodeIndex;
}

function aJob(): ImportJob {
  const values = (title: string) => ({
    title,
    barcode: null,
    platformText: 'PS2',
    platformId: PS2_ID,
    kind: 'game',
    purchasePrice: { amountMinor: 1995, currency: 'EUR' },
    attributes: { platform: PS2_ID, format: 'physical' },
    customValues: { cf_x: true },
  });
  return ImportJob.start({
    id: CONTRACT_JOB_ID,
    collectionId: TARGET_COLLECTION,
    ownerId: TARGET_OWNER,
    fileName: 'juegos.csv',
    ignoredColumns: ['Notas'],
    rows: [
      newRow(2, values('Ico'), []),
      newRow(3, values('Zelda'), [{ path: 'region', code: 'invalid_value' }]),
    ],
    now: NOW,
  });
}

/**
 * Contrato de ImportJobRepository y BarcodeIndex, para los fakes y PostgreSQL. Necesita la
 * colección TARGET_COLLECTION de TARGET_OWNER.
 */
export function importRepositoriesContract(
  name: string,
  setup: () => Promise<ImportRepositoriesFixture>,
) {
  describe(`Repositorios de importación (${name})`, () => {
    let f: ImportRepositoriesFixture;

    beforeEach(async () => {
      f = await setup();
    });

    it('guarda el trabajo con sus filas y lo devuelve igual', async () => {
      const job = aJob();
      await f.jobs.insert(job);

      const found = await f.jobs.findById(CONTRACT_JOB_ID);
      expect(found?.toProps()).toEqual(aJob().toProps());
    });

    it('guarda los cambios de estado y de las filas', async () => {
      await f.jobs.insert(aJob());
      const job = await f.jobs.findById(CONTRACT_JOB_ID);
      if (!job) throw new Error('debería existir');
      job.identify(
        2,
        {
          candidates: [
            {
              provider: 'igdb',
              externalId: '1',
              title: 'Ico',
              releaseYear: 2001,
              platformIds: [PS2_ID],
              coverUrl: null,
              score: 1,
            },
          ],
        },
        NOW,
      );
      job.finishIdentification(NOW);
      job.confirm('skip', NOW);
      job.recordImported(2, '00000000-0000-7000-8000-0000000e0001', NOW);
      job.recordSkipped(3, NOW);
      job.complete(new Date('2026-03-01T11:00:00.000Z'));
      await f.jobs.save(job);

      const saved = await f.jobs.findById(CONTRACT_JOB_ID);
      expect(saved?.toProps()).toEqual(job.toProps());
      expect(saved?.status).toBe('completed');
      expect(saved?.rows.map((r) => r.outcome)).toEqual(['imported', 'skipped']);
    });

    it('solo la dueña la encuentra, y por su colección', async () => {
      await f.jobs.insert(aJob());
      expect(
        await f.jobs.findOwned(TARGET_COLLECTION, CONTRACT_JOB_ID, TARGET_OWNER),
      ).not.toBeNull();
      expect(await f.jobs.findOwned(TARGET_COLLECTION, CONTRACT_JOB_ID, BOB)).toBeNull();
      expect(await f.jobs.findOwned(BOB, CONTRACT_JOB_ID, TARGET_OWNER)).toBeNull();
      expect(await f.jobs.findById('00000000-0000-7000-8000-0000000d0009')).toBeNull();
    });

    it('el índice de códigos recuerda la última identificación de cada código', async () => {
      const mapping = {
        barcode: '711719',
        provider: 'igdb',
        externalId: '1',
        title: 'Ico',
        platformId: PS2_ID,
      };
      await f.barcodes.remember(mapping, NOW);
      await f.barcodes.remember({ ...mapping, externalId: '2', platformId: null }, NOW);
      expect(await f.barcodes.find('711719')).toEqual({
        ...mapping,
        externalId: '2',
        platformId: null,
      });
      expect(await f.barcodes.find('000')).toBeNull();
    });
  });
}
