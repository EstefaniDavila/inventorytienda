export interface ExpensePdfRow {
  dateLabel: string;
  description: string;
  category: string;
  paymentOrDoc: string;
  amount: number;
}

export interface ExpensePdfCategoryTotal {
  category: string;
  total: number;
}

export interface ExpensePdfOptions {
  businessName?: string;
  periodLabel: string;
  fileName: string;
  operationalTotal: number;
  purchasesTotal: number;
  grandTotal: number;
  categoryTotals: ExpensePdfCategoryTotal[];
  rows: ExpensePdfRow[];
}

function encodeWinAnsiByte(code: number): number {
  if (code <= 0xff) return code;
  const map: Record<number, number> = {
    0x20ac: 0x80, // €
    0x2013: 0x96, // –
    0x2014: 0x97, // —
    0x2018: 0x91, // ‘
    0x2019: 0x92, // ’
    0x201c: 0x93, // “
    0x201d: 0x94, // ”
    0x2022: 0x95, // •
  };
  return map[code] ?? 0x3f; // '?'
}

function toWinAnsiBytes(str: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    bytes.push(encodeWinAnsiByte(str.charCodeAt(i)));
  }
  return bytes;
}

function escapePdfText(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/\r|\n/g, ' ');
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 3))}...`;
}

function padRight(text: string, len: number): string {
  const t = truncateText(text, len);
  return t + ' '.repeat(Math.max(0, len - t.length));
}

export function downloadExpensesPdf(opts: ExpensePdfOptions): void {
  const pageWidth = 595;
  const pageHeight = 842;
  const leftMargin = 40;
  const rightEdge = 555;

  const pageStreams: string[] = [];
  let cmds: string[] = [];
  let y = 795;

  const pushText = (x: number, yPos: number, text: string, bold = false, size = 10, rgb = '0.06 0.09 0.16') => {
    const font = bold ? '/F2' : '/F1';
    cmds.push(`${rgb} rg BT ${font} ${size} Tf 1 0 0 1 ${x} ${yPos} Tm (${escapePdfText(text)}) Tj ET`);
  };

  const pushLine = (x1: number, y1: number, x2: number, y2: number, width = 0.7, rgb = '0.8 0.84 0.88') => {
    cmds.push(`${rgb} RG ${width} w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  const startNewPage = (isFirst: boolean) => {
    if (!isFirst) {
      pageStreams.push(cmds.join('\n'));
      cmds = [];
      y = 795;
    }

    pushText(leftMargin, y, (opts.businessName || 'CASA DE PRODUCTOS NATURALES DAYAN').toUpperCase(), true, 14, '0.11 0.31 0.85');
    y -= 18;
    pushText(leftMargin, y, `REPORTE DE GASTOS - ${opts.periodLabel}`, true, 11);
    pushText(415, y, `Emitido: ${new Date().toLocaleDateString('es-PE')}`, false, 9, '0.39 0.45 0.55');
    y -= 10;
    pushLine(leftMargin, y, rightEdge, y, 1.2, '0.15 0.39 0.92');
    y -= 18;
  };

  startNewPage(true);

  // Summary section on first page
  pushText(
    leftMargin,
    y,
    `Gastos operativos: S/ ${opts.operationalTotal.toFixed(2)}   |   Compras a proveedores: S/ ${opts.purchasesTotal.toFixed(2)}   |   TOTAL: S/ ${opts.grandTotal.toFixed(2)}`,
    true,
    10
  );
  y -= 16;

  if (opts.categoryTotals.length > 0) {
    const catSummary = opts.categoryTotals
      .map((c) => `${truncateText(c.category, 24)}: S/ ${c.total.toFixed(2)}`)
      .join('  •  ');
    const chunks: string[] = [];
    let current = '';
    for (const part of catSummary.split('  •  ')) {
      if ((current + '  •  ' + part).length > 92 && current) {
        chunks.push(current);
        current = part;
      } else {
        current = current ? `${current}  •  ${part}` : part;
      }
    }
    if (current) chunks.push(current);

    for (const line of chunks) {
      pushText(leftMargin, y, line, false, 8.5, '0.28 0.33 0.41');
      y -= 13;
    }
  }

  y -= 6;
  pushLine(leftMargin, y, rightEdge, y, 0.8);
  y -= 16;

  const drawTableHeader = () => {
    pushText(leftMargin, y, 'FECHA', true, 9);
    pushText(108, y, 'CONCEPTO / DETALLE', true, 9);
    pushText(300, y, 'CATEGORIA', true, 9);
    pushText(418, y, 'PAGO / DOC', true, 9);
    pushText(495, y, 'MONTO (S/)', true, 9);
    y -= 7;
    pushLine(leftMargin, y, rightEdge, y, 1.0, '0.2 0.25 0.33');
    y -= 15;
  };

  drawTableHeader();

  if (opts.rows.length === 0) {
    pushText(leftMargin, y, 'No hay gastos ni compras registradas para este periodo.', false, 10, '0.39 0.45 0.55');
    y -= 20;
  } else {
    for (const row of opts.rows) {
      if (y < 72) {
        startNewPage(false);
        drawTableHeader();
      }
      pushText(leftMargin, y, padRight(row.dateLabel, 10), false, 8.8);
      pushText(108, y, truncateText(row.description, 34), false, 8.8);
      pushText(300, y, truncateText(row.category, 21), false, 8.5, '0.28 0.33 0.41');
      pushText(418, y, truncateText(row.paymentOrDoc, 14), false, 8.5, '0.28 0.33 0.41');
      pushText(495, y, `S/ ${row.amount.toFixed(2)}`, true, 9, '0.73 0.11 0.11');
      y -= 6;
      pushLine(leftMargin, y, rightEdge, y, 0.4, '0.9 0.92 0.95');
      y -= 13;
    }
  }

  if (y < 70) {
    startNewPage(false);
  }
  y -= 4;
  pushLine(leftMargin, y, rightEdge, y, 1.2, '0.15 0.39 0.92');
  y -= 16;
  pushText(340, y, `TOTAL GENERAL (${opts.rows.length} mov.):`, true, 10);
  pushText(495, y, `S/ ${opts.grandTotal.toFixed(2)}`, true, 11, '0.73 0.11 0.11');

  pageStreams.push(cmds.join('\n'));

  // Assemble PDF binary with exact byte xref offsets
  const objects: number[][] = [];
  // Obj 1: Catalog, Obj 2: Pages, Obj 3: Helvetica, Obj 4: Helvetica-Bold
  const pageCount = pageStreams.length;
  const pageObjNums: number[] = [];
  for (let i = 0; i < pageCount; i++) {
    pageObjNums.push(5 + i * 2);
  }

  objects.push(toWinAnsiBytes('<< /Type /Catalog /Pages 2 0 R >>'));
  objects.push(toWinAnsiBytes(`<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageCount} >>`));
  objects.push(toWinAnsiBytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'));
  objects.push(toWinAnsiBytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'));

  for (let i = 0; i < pageCount; i++) {
    const pageObj = 5 + i * 2;
    const contentObj = pageObj + 1;
    const streamBytes = toWinAnsiBytes(pageStreams[i]);

    objects.push(
      toWinAnsiBytes(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObj} 0 R >>`
      )
    );
    const header = toWinAnsiBytes(`<< /Length ${streamBytes.length} >>\nstream\n`);
    const footer = toWinAnsiBytes('\nendstream');
    objects.push([...header, ...streamBytes, ...footer]);
  }

  const pdfBytes: number[] = [...toWinAnsiBytes('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')];
  const offsets: number[] = [0];

  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdfBytes.length);
    const objHead = toWinAnsiBytes(`${i + 1} 0 obj\n`);
    const objFoot = toWinAnsiBytes('\nendobj\n');
    pdfBytes.push(...objHead, ...objects[i], ...objFoot);
  }

  const xrefOffset = pdfBytes.length;
  pdfBytes.push(...toWinAnsiBytes(`xref\n0 ${objects.length + 1}\n`));
  pdfBytes.push(...toWinAnsiBytes('0000000000 65535 f \n'));
  for (let i = 1; i <= objects.length; i++) {
    const offStr = String(offsets[i]).padStart(10, '0');
    pdfBytes.push(...toWinAnsiBytes(`${offStr} 00000 n \n`));
  }

  pdfBytes.push(
    ...toWinAnsiBytes(
      `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
    )
  );

  const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = opts.fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
