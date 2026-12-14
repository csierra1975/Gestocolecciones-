import { writeFileSync } from 'node:fs';
import { buildApiDocument } from '../src/openapi/api-operations.js';

/** Escribe openapi.json (lo usa el frontend para generar su cliente). */
const target = new URL('../openapi.json', import.meta.url);
writeFileSync(target, `${JSON.stringify(buildApiDocument(), null, 2)}\n`);
