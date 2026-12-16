import { describe, expect, it } from 'vitest';
import type { AppraisalLine, AppraisalReport } from '../domain/appraisal-report.js';
import { formatMinor, latin1, PdfKitReportRenderer } from './pdfkit-report-renderer.js';

const report = (lines: AppraisalLine[], over: Partial<AppraisalReport> = {}): AppraisalReport => ({
  collectionName: 'Retro ¡ñ! ゲーム',
  generatedAt: new Date('2026-06-10T10:00:00.000Z'),
  lines,
  totals: [{ currency: 'EUR', amountMinor: 6000 }],
  itemCount: lines.length,
  unitCount: lines.length,
  truncated: false,
  ...over,
});

const line = (i: number): AppraisalLine => ({
  title: `Juego número ${String(i)} ゲーム con un título bastante largo para comprobar el recorte`,
  status: i % 2 ? 'owned' : 'lent',
  quantity: 1,
  conditionGrade: 'very_good',
  acquiredAt: '2024-05-01',
  purchasePrice: { amountMinor: 3000, currency: 'EUR' },
  purchasePlace: null,
});

const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');
const pages = (bytes: Uint8Array) => (text(bytes).match(/\/Type \/Page\b/g) ?? []).length;

describe('PdfKitReportRenderer', () => {
  const renderer = new PdfKitReportRenderer();

  it('genera un PDF válido, también sin ítems y con caracteres fuera de Latin-1', async () => {
    const empty = await renderer.render(report([], { totals: [] }), 'es');
    expect(text(empty).startsWith('%PDF-')).toBe(true);
    expect(pages(empty)).toBe(1);
    const one = await renderer.render(report([line(1)]), 'en');
    expect(text(one).startsWith('%PDF-')).toBe(true);
  });

  it('pasa a más páginas cuando hay muchos ítems', async () => {
    const lines = Array.from({ length: 120 }, (_, i) => line(i));
    const pdf = await renderer.render(report(lines, { truncated: true }), 'es');
    expect(pages(pdf)).toBeGreaterThan(2);
  });
});

describe('latin1 y formatMinor', () => {
  it('sustituye lo que las fuentes estándar no pueden dibujar y junta espacios', () => {
    expect(latin1('Pokémon  ゲーム ñ')).toBe('Pokémon ??? ñ');
  });

  it('formatea importes respetando los decimales de la moneda', () => {
    expect(formatMinor(1250, 'EUR', 'en')).toBe('€12.50');
    expect(formatMinor(500, 'JPY', 'en')).toBe('¥500');
  });
});
