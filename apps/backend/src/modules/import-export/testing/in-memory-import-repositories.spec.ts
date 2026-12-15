import { importRepositoriesContract } from './import-repositories.contract.js';
import { InMemoryExportJobRepository } from './in-memory-export-job-repository.js';
import { InMemoryBarcodeIndex } from './in-memory-barcode-index.js';
import { InMemoryImportJobRepository } from './in-memory-import-job-repository.js';

importRepositoriesContract('en memoria', () =>
  Promise.resolve({
    jobs: new InMemoryImportJobRepository(),
    barcodes: new InMemoryBarcodeIndex(),
    exports: new InMemoryExportJobRepository(),
  }),
);
