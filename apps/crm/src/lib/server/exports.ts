/* pdf-lib StandardFonts.Helvetica supports only WinAnsi (Windows-1252). Unsupported characters cause drawText to throw an EncodingError, breaking the export. Sanitize strings before rendering: map common unsupported characters to ASCII alternatives and replace other unsupported characters with ?. Preserve ASCII, supported Latin-1 accents and Windows-1252 punctuation. */
const WINANSI_REPLACEMENTS: Record<string, string> = {
  Δ: 'D',
  δ: 'd',
  '→': '->',
  '←': '<-',
  '↑': '^',
  '↓': 'v',
  '⇒': '=>',
  '⇐': '<=',
  '★': '*',
  '✓': 'OK',
  '✗': 'X',
  '◯': 'o',
  '●': '*',
  ' ': ' ', // NARROW NO-BREAK SPACE used by Intl currency formatting in some Node versions
  ' ': ' ', // THIN SPACE
};

// Windows-1252 characters above 0x7F that are absent from Latin-1 but
// valid for this encoding: smart quotes, dashes, ellipsis and euro.
const WIN1252_EXTRAS = new Set<number>([
  0x152, 0x153, 0x160, 0x161, 0x178, 0x17d, 0x17e, 0x192, 0x2c6, 0x2dc, 0x2013, 0x2014, 0x2018,
  0x2019, 0x201a, 0x2039, 0x201c, 0x201d, 0x201e, 0x2020, 0x2021, 0x2022, 0x2026, 0x2030, 0x203a,
  0x20ac, 0x2122,
]);

export function sanitizeForWinAnsi(s: string): string {
  let out = '';
  for (const ch of s) {
    const replacement = WINANSI_REPLACEMENTS[ch];
    if (replacement !== undefined) {
      out += replacement;
      continue;
    }
    const code = ch.charCodeAt(0);
    // Tab, LF, CR — preserva.
    if (code === 9 || code === 10 || code === 13) {
      out += ch;
    } else if (code >= 0x20 && code <= 0x7e) {
      // Printable ASCII.
      out += ch;
    } else if (code >= 0xa0 && code <= 0xff) {
      // Latin-1 supplement
      out += ch;
    } else if (WIN1252_EXTRAS.has(code)) {
      // Smart quotes, ellipsis, em/en dash, euro, etc.
      out += ch;
    } else {
      // Use a safe fallback for all other characters. '?' is universal and
      // visibly indicates a missing character instead of breaking the PDF.
      out += '?';
    }
  }
  return out;
}

export function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[",\r\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildCsv(headers: string[], rows: (string | number | null | undefined)[][]) {
  const head = headers.map(csvEscape).join(',');
  const body = rows.map((r) => r.map(csvEscape).join(',')).join('\n');
  // UTF-8 BOM for Excel compatibility on pt-PT systems
  return '﻿' + head + '\n' + body + '\n';
}

interface PdfTableOptions {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: string[][];
  columnWidths?: number[];
}

export async function buildPdfTable(opts: PdfTableOptions): Promise<Uint8Array> {
  // CSV and text sanitization do not need to load the PDF engine.
  const { PDFDocument, StandardFonts, rgb, PageSizes } = await import('pdf-lib');
  const { printBrand, titleSize } = await import('./printBrand');
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  // A4 landscape
  let page = pdf.addPage([PageSizes.A4[1], PageSizes.A4[0]]);
  const { width, height } = page.getSize();
  const margin = 30;
  let y = height - margin;

  // Header band
  page.drawRectangle({
    x: 0,
    y: height - 60,
    width,
    height: 60,
    color: rgb(...printBrand.banner),
  });
  const name = sanitizeForWinAnsi(printBrand.title);
  page.drawText(name, {
    x: margin,
    y: height - 30,
    size: titleSize(bold, name, 18, width - 2 * margin - 145),
    font: bold,
    color: rgb(...printBrand.onBanner),
  });
  const caption = sanitizeForWinAnsi(printBrand.caption);
  page.drawText(caption, {
    x: margin,
    y: height - 48,
    size: titleSize(font, caption, 8, width - 2 * margin - 145),
    font,
    color: rgb(...printBrand.onBanner),
  });
  const date = new Date().toLocaleDateString('pt-PT');
  page.drawText(`Exportado: ${date}`, {
    x: width - margin - 120,
    y: height - 30,
    size: 9,
    font,
    color: rgb(...printBrand.onBanner),
  });

  y = height - 90;
  page.drawText(sanitizeForWinAnsi(opts.title.toUpperCase()), {
    x: margin,
    y,
    size: 16,
    font: bold,
  });
  y -= 18;
  if (opts.subtitle) {
    page.drawText(sanitizeForWinAnsi(opts.subtitle), {
      x: margin,
      y,
      size: 9,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });
    y -= 18;
  }
  y -= 8;

  const colWidths =
    opts.columnWidths ??
    new Array(opts.headers.length).fill((width - margin * 2) / opts.headers.length);

  // Table header
  let x = margin;
  page.drawRectangle({
    x: margin - 4,
    y: y - 4,
    width: width - margin * 2 + 8,
    height: 18,
    color: rgb(0.95, 0.95, 0.96),
  });
  for (let i = 0; i < opts.headers.length; i++) {
    page.drawText(sanitizeForWinAnsi(opts.headers[i] ?? ''), {
      x,
      y: y + 2,
      size: 8,
      font: bold,
      color: rgb(0.2, 0.2, 0.2),
    });
    x += colWidths[i] ?? 80;
  }
  y -= 18;

  // Rows
  const rowHeight = 16;
  const fontSize = 9;
  for (const row of opts.rows) {
    if (y < margin + 30) {
      page = pdf.addPage([PageSizes.A4[1], PageSizes.A4[0]]);
      y = height - margin;
    }
    x = margin;
    for (let i = 0; i < row.length; i++) {
      const cell = row[i] ?? '';
      const trimmed = sanitizeForWinAnsi(cell.length > 36 ? cell.slice(0, 33) + '…' : cell);
      page.drawText(trimmed, { x, y, size: fontSize, font, color: rgb(0.15, 0.15, 0.17) });
      x += colWidths[i] ?? 80;
    }
    page.drawLine({
      start: { x: margin, y: y - 4 },
      end: { x: width - margin, y: y - 4 },
      thickness: 0.4,
      color: rgb(0.85, 0.85, 0.85),
    });
    y -= rowHeight;
  }

  return await pdf.save();
}
