import type { TVPSSDatabaseState } from '../types/tvpss';

function sanitizeFormulaCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  // Elakkan formula injection dalam Excel / hamparan
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

function sanitizeCsvCell(value: string | number | null | undefined): string {
  const safe = sanitizeFormulaCell(value);
  return `"${safe.replace(/"/g, '""')}"`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): void {
  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(',')),
  ];
  // UTF-8 BOM supaya Excel memaparkan aksara Bahasa Melayu dengan tepat
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

/**
 * Mengeksport hamparan Excel menggunakan format standard XML SpreadsheetML (.xls)
 * tanpa kebergantungan pihak ketiga yang berisiko, menyokong UTF-8 Bahasa Melayu
 * dan dibuka terus oleh Microsoft Excel, LibreOffice Calc serta Google Sheets.
 */
export function exportToExcel(
  filename: string,
  sheets: Array<{
    sheetName: string;
    headers: string[];
    rows: Array<Array<string | number | null | undefined>>;
  }>
): void {
  const worksheetsXml = sheets
    .map((sheet) => {
      const cleanName = escapeXml(
        sheet.sheetName.slice(0, 31).replace(/[\\/?*[\]:]/g, ' ')
      );

      const headerCells = sheet.headers
        .map(
          (h) =>
            `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(
              sanitizeFormulaCell(h)
            )}</Data></Cell>`
        )
        .join('');

      const dataRows = sheet.rows
        .map((row) => {
          const cells = row
            .map((cell) => {
              if (typeof cell === 'number' && Number.isFinite(cell)) {
                return `<Cell ss:StyleID="Num"><Data ss:Type="Number">${cell}</Data></Cell>`;
              }
              return `<Cell ss:StyleID="Text"><Data ss:Type="String">${escapeXml(
                sanitizeFormulaCell(cell)
              )}</Data></Cell>`;
            })
            .join('');
          return `<Row>${cells}</Row>`;
        })
        .join('');

      return `<Worksheet ss:Name="${cleanName}"><Table><Row>${headerCells}</Row>${dataRows}</Table></Worksheet>`;
    })
    .join('');

  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Header">
      <Font ss:Bold="1" ss:Color="#D4AF37" ss:Size="10"/>
      <Interior ss:Color="#0C0C0E" ss:Pattern="Solid"/>
      <Alignment ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="Text">
      <Font ss:Color="#171717" ss:Size="10"/>
      <Alignment ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="Num">
      <Font ss:Color="#171717" ss:Size="10"/>
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
    </Style>
  </Styles>
  ${worksheetsXml}
</Workbook>`;

  const blob = new Blob([workbookXml], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const baseName = filename.replace(/\.(xlsx|xls)$/i, '');
  triggerDownload(blob, `${baseName}.xls`);
}

export function exportDatabaseBackupJson(state: TVPSSDatabaseState): void {
  const payload = {
    system: 'TVPSS DESMIN 2027 – Crew Management System',
    exportedAt: new Date().toISOString(),
    schemaVersion: '1.0',
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `TVPSS_DESMIN_2027_Sandaran_${stamp}.json`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
