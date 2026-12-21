import { describe, expect, it } from 'vitest';
import {
  healthReportSchema,
  livenessSchema,
  problemDetailsSchema,
  searchGamesQuerySchema,
  searchWorksQuerySchema,
} from './index.js';

describe('contracts', () => {
  it('acepta un informe de salud válido', () => {
    const report = {
      status: 'up',
      checkedAt: '2026-01-01T00:00:00.000Z',
      components: [{ name: 'database', status: 'up', latencyMs: 3 }],
    };
    expect(healthReportSchema.parse(report)).toEqual(report);
  });

  it('rechaza un estado desconocido', () => {
    expect(livenessSchema.safeParse({ status: 'maybe', version: '1' }).success).toBe(false);
  });

  it('valida Problem Details con código estable', () => {
    const problem = { type: 'about:blank', title: 'Not Found', status: 404, code: 'not_found' };
    expect(problemDetailsSchema.parse(problem)).toEqual(problem);
    expect(problemDetailsSchema.safeParse({ ...problem, status: 200 }).success).toBe(false);
  });

  it('lee skipCatalog de la query como booleano y los filtros, uno o varios, como clave:valor', () => {
    expect(
      searchWorksQuerySchema.parse({ text: 'dune', filter: 'year:1984', skipCatalog: 'true' }),
    ).toEqual({ text: 'dune', filter: 'year:1984', limit: 10, skipCatalog: true });
    expect(
      searchWorksQuerySchema.parse({
        text: 'dune',
        filter: ['a:1', 'b:x:y'],
        skipCatalog: 'false',
      }),
    ).toMatchObject({ filter: ['a:1', 'b:x:y'], skipCatalog: false });
    expect(searchWorksQuerySchema.safeParse({ text: 'dune', skipCatalog: 'si' }).success).toBe(
      false,
    );
    expect(searchWorksQuerySchema.safeParse({ text: 'dune', filter: '1984' }).success).toBe(false);
  });

  it('lee las etiquetas de la búsqueda de juegos separadas por comas', () => {
    expect(
      searchGamesQuerySchema.parse({ text: 'metal gear', tags: ' Stealth, ,Shooter ' }).tags,
    ).toEqual(['Stealth', 'Shooter']);
    expect(searchGamesQuerySchema.parse({ text: 'metal gear' }).tags).toBeUndefined();
    expect(searchGamesQuerySchema.safeParse({ text: 'ico', tags: 'a,b,c,d,e,f' }).success).toBe(
      false,
    );
    expect(searchGamesQuerySchema.safeParse({ text: 'ico', tags: 'x'.repeat(41) }).success).toBe(
      false,
    );
  });
});
