import { escapeFormula, unescapeFormula } from './csv-formula.js';

describe('escapeFormula', () => {
  it.each([
    '=HYPERLINK("http://x","clic")',
    '+cmd|"/c calc"!A1',
    '-2+3',
    '@SUM(A1)',
    '\t=1',
    '\r=1',
  ])('antepone un apóstrofo a %j', (cell) => {
    expect(escapeFormula(cell)).toBe(`'${cell}`);
  });

  it.each(['Ico', '', '-5', '+34', '-12,50', '3.5', "'ya con apóstrofo", 'a=b'])(
    'deja %j tal cual',
    (cell) => {
      expect(escapeFormula(cell)).toBe(cell);
    },
  );
});

describe('unescapeFormula', () => {
  it('quita el apóstrofo que protegía una fórmula y respeta el resto', () => {
    expect(unescapeFormula("'=1+1")).toBe('=1+1');
    expect(unescapeFormula("'@user")).toBe('@user');
    expect(unescapeFormula("'hola")).toBe("'hola");
    expect(unescapeFormula('Ico')).toBe('Ico');
  });

  it('hace el viaje de ida y vuelta', () => {
    for (const cell of ['=1+1', '-2+3', '@x', 'Zelda', '-5', "'texto"]) {
      expect(unescapeFormula(escapeFormula(cell))).toBe(cell);
    }
  });
});
