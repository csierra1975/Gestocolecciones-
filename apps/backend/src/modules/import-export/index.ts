// API pública del módulo import-export: lo único que otros módulos pueden importar.
export { ImportExportModule } from './import-export.module.js';
// Puertos que los tests de la aplicación completa sustituyen por fakes.
export { IMPORT_JOB_REPOSITORY } from './application/ports/import-job-repository.js';
export { BARCODE_INDEX } from './application/ports/barcode-index.js';
export { IMPORT_QUEUE } from './application/ports/import-queue.js';
export { EXPORT_JOB_REPOSITORY } from './application/ports/export-job-repository.js';
// Casos de uso que ejecuta la cola (los tests e2e los llaman sin Redis).
export { IdentifyImport } from './application/identify-import.use-case.js';
export { RunImport } from './application/run-import.use-case.js';
export { RunExport } from './application/export.use-cases.js';
export { IMPORT_EXPORT_OPERATIONS } from './interface/import-export.openapi.js';
export { BARCODES_OPERATIONS } from './interface/barcodes.openapi.js';
