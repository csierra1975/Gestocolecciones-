import PDFDocument from 'pdfkit';
import type { ReportLang, ReportRenderer } from '../application/ports/ports.js';
import type { AppraisalReport } from '../domain/appraisal-report.js';

const TEXT: Record<
  ReportLang,
  {
    title: string;
    collection: string;
    date: string;
    items: string;
    units: string;
    paid: string;
    columns: readonly [string, string, string, string, string, string];
    none: string;
    truncated: string;
    disclaimer: string;
    page: string;
    grades: Record<string, string>;
    statuses: Record<string, string>;
  }
> = {
  es: {
    title: 'Informe de colección',
    collection: 'Colección',
    date: 'Generado el',
    items: 'Ítems',
    units: 'Unidades',
    paid: 'Total pagado',
    columns: ['Título', 'Estado', 'Uds.', 'Conservación', 'Compra', 'Precio'],
    none: 'No hay ítems en propiedad en esta colección.',
    truncated: 'El informe se ha cortado en el máximo de ítems.',
    disclaimer:
      'Este informe recoge lo que su autor ha declarado en Gestocolecciones (estado y precio de compra). No es una tasación profesional ni sustituye a una.',
    page: 'Página',
    grades: {
      sealed: 'Precintado',
      like_new: 'Como nuevo',
      very_good: 'Muy bueno',
      good: 'Bueno',
      fair: 'Aceptable',
      poor: 'Malo',
      for_parts: 'Para piezas',
      mint: 'Mint',
      near_mint: 'Near Mint',
      excellent: 'Excelente',
      light_played: 'Poco jugada',
      played: 'Jugada',
    },
    statuses: { owned: 'En propiedad', lent: 'Prestado' },
  },
  en: {
    title: 'Collection report',
    collection: 'Collection',
    date: 'Generated on',
    items: 'Items',
    units: 'Units',
    paid: 'Total paid',
    columns: ['Title', 'Status', 'Qty', 'Condition', 'Bought', 'Price'],
    none: 'There are no owned items in this collection.',
    truncated: 'The report was cut at the maximum number of items.',
    disclaimer:
      'This report lists what its author declared in Gestocolecciones (condition and purchase price). It is not a professional appraisal and does not replace one.',
    page: 'Page',
    grades: {
      sealed: 'Sealed',
      like_new: 'Like new',
      very_good: 'Very good',
      good: 'Good',
      fair: 'Fair',
      poor: 'Poor',
      for_parts: 'For parts',
      mint: 'Mint',
      near_mint: 'Near Mint',
      excellent: 'Excellent',
      light_played: 'Light Played',
      played: 'Played',
    },
    statuses: { owned: 'Owned', lent: 'Lent out' },
  },
};

const MARGIN = 40;
const ROW_HEIGHT = 18;
const WIDTHS = [185, 65, 30, 75, 65, 95] as const;
const INK = '#1f2933';
const MUTED = '#5f6b76';

/** Las fuentes estándar de PDF solo cubren Latin-1: lo demás se sustituye por «?». */
export function latin1(text: string): string {
  let out = '';
  for (const char of text) {
    const code = char.codePointAt(0) ?? 63;
    out +=
      code === 10 || code === 9 || (code >= 32 && code < 127) || (code >= 160 && code <= 255)
        ? char
        : '?';
  }
  return out.replace(/\s+/g, ' ');
}

export function formatMinor(amountMinor: number, currency: string, lang: ReportLang): string {
  const format = new Intl.NumberFormat(lang, { style: 'currency', currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(amountMinor / 10 ** digits);
}

/** Dibuja el informe con PDFKit y las fuentes estándar de PDF (sin ficheros de fuentes). */
export class PdfKitReportRenderer implements ReportRenderer {
  render(report: AppraisalReport, lang: ReportLang): Promise<Uint8Array> {
    const t = TEXT[lang];
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: MARGIN,
        bufferPages: true,
        info: {
          Title: latin1(`${t.title} - ${report.collectionName}`),
          Creator: 'Gestocolecciones',
        },
      });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => {
        resolve(new Uint8Array(Buffer.concat(chunks)));
      });
      doc.on('error', reject);

      const left = MARGIN;
      const bottom = doc.page.height - MARGIN - 30;

      doc.fillColor(INK).font('Helvetica-Bold').fontSize(20).text(t.title, left, MARGIN);
      doc.moveDown(0.3).font('Helvetica').fontSize(12);
      doc.text(`${t.collection}: ${latin1(report.collectionName)}`);
      doc
        .fillColor(MUTED)
        .text(
          `${t.date}: ${new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(report.generatedAt)}`,
        );
      doc.fillColor(INK).moveDown(0.6);
      doc.text(`${t.items}: ${String(report.itemCount)}   ${t.units}: ${String(report.unitCount)}`);
      for (const total of report.totals) {
        doc
          .font('Helvetica-Bold')
          .text(
            `${t.paid} (${total.currency}): ${formatMinor(total.amountMinor, total.currency, lang)}`,
          );
      }
      doc.font('Helvetica');
      if (report.truncated) doc.fillColor(MUTED).text(t.truncated).fillColor(INK);
      doc.moveDown(0.8);

      const header = (y: number): number => {
        doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED);
        let x = left;
        t.columns.forEach((label, i) => {
          doc.text(label, x, y, { width: WIDTHS[i] ?? 60, lineBreak: false });
          x += WIDTHS[i] ?? 60;
        });
        doc
          .moveTo(left, y + 13)
          .lineTo(left + WIDTHS.reduce((a, b) => a + b, 0), y + 13)
          .strokeColor('#c9d1d9')
          .stroke();
        doc.font('Helvetica').fillColor(INK);
        return y + ROW_HEIGHT;
      };

      let y = header(doc.y);
      if (report.lines.length === 0) {
        doc.fontSize(11).text(t.none, left, y);
      }
      for (const line of report.lines) {
        if (y + ROW_HEIGHT > bottom) {
          doc.addPage();
          y = header(MARGIN);
        }
        const cells = [
          latin1(line.title),
          t.statuses[line.status] ?? line.status,
          String(line.quantity),
          line.conditionGrade ? (t.grades[line.conditionGrade] ?? line.conditionGrade) : '-',
          line.acquiredAt ?? '-',
          line.purchasePrice
            ? formatMinor(line.purchasePrice.amountMinor, line.purchasePrice.currency, lang)
            : '-',
        ];
        doc.fontSize(9).fillColor(INK);
        let x = left;
        cells.forEach((cell, i) => {
          doc.text(cell, x, y, {
            width: (WIDTHS[i] ?? 60) - 6,
            height: ROW_HEIGHT - 4,
            lineBreak: false,
            ellipsis: true,
          });
          x += WIDTHS[i] ?? 60;
        });
        y += ROW_HEIGHT;
      }

      // Aviso y número de página en cada hoja.
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        doc.fontSize(8).fillColor(MUTED);
        doc.text(t.disclaimer, left, doc.page.height - MARGIN - 18, {
          width: doc.page.width - MARGIN * 2 - 70,
          lineBreak: true,
          height: 24,
        });
        doc.text(
          `${t.page} ${String(i + 1)}/${String(range.count)}`,
          doc.page.width - MARGIN - 70,
          doc.page.height - MARGIN - 18,
          { width: 70, align: 'right', lineBreak: false },
        );
      }
      doc.end();
    });
  }
}
